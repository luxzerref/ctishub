import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { ARCHIVED_DOCUMENT_FOLDER_KEY } from "@/modules/documents/nextcloud-file-actions";

export type ArchiveConflictCode =
  "NOT_REGISTERED" | "DOCUMENT_LINKED" | "ARCHIVE_CONFLICT" | "STALE_FILE" |
  "FILE_ALREADY_REGISTERED";

export class ArchiveConflictError extends Error {
  constructor(readonly code: ArchiveConflictCode) {
    super(code);
    this.name = "ArchiveConflictError";
  }
}

export type ArchiveReservation = {
  id: string;
  reservedRevision: number;
  originalFolderKey: string;
  originalFileName: string;
};

export type ArchiveRegistrationTarget = {
  folderKey: string;
  fileName: string;
  fileId: string;
  etag: string;
  revision: number | null;
  sizeBytes?: number | null;
  mimeType?: string | null;
};

/**
 * Reserve the document first; competing metadata edits see a new revision
 * and a non-null archivePendingAt and cannot silently relink the file.
 * No Nextcloud operation takes place inside the database transaction.
 */
export async function reserveDocumentArchive(
  target: ArchiveRegistrationTarget,
  actorId: string,
): Promise<ArchiveReservation> {
  return prisma.$transaction(async tx => {
    const doc = await tx.document.findUnique({
      where: { folderKey_fileName: { folderKey: target.folderKey, fileName: target.fileName } },
      include: { _count: { select: { stakeholders: true, activities: true } } },
    });
    if (!doc) {
      // A file uploaded directly to Nextcloud is not yet registered in CTIS.
      // Register and reserve it in one atomic transaction, so no untracked
      // WebDAV MOVE can happen and no separate registration click is needed.
      if (target.revision !== null) throw new ArchiveConflictError("ARCHIVE_CONFLICT");
      const other = await tx.document.findUnique({
        where: { providerFileId: target.fileId },
        select: { id: true },
      });
      if (other) throw new ArchiveConflictError("FILE_ALREADY_REGISTERED");

      const document = await tx.document.create({
        data: {
          folderKey: target.folderKey,
          fileName: target.fileName,
          title: target.fileName,
          providerFileId: target.fileId,
          providerEtag: target.etag,
          createdById: actorId,
          revision: 2,
          archivePendingAt: new Date(),
          versions: {
            create: [{
              versionNumber: 1,
              providerFileId: target.fileId,
              providerEtag: target.etag,
              sizeBytes: target.sizeBytes != null && Number.isSafeInteger(target.sizeBytes) &&
                target.sizeBytes >= 0 ? BigInt(target.sizeBytes) : null,
              mimeType: target.mimeType ?? null,
            }],
          },
        },
        select: { id: true },
      });
      await tx.auditLog.create({
        data: {
          actorId, action: "document.registry.auto_created_for_archive",
          entityType: "document", entityId: document.id,
          details: {
            folder_key: target.folderKey, file_name: target.fileName,
            provider_file_id: target.fileId,
          },
        },
      });
      await tx.auditLog.create({
        data: {
          actorId, action: "document.archive.requested",
          entityType: "document", entityId: document.id,
          details: {
            source_folder: target.folderKey,
            source_file: target.fileName,
            provider_file_id: target.fileId,
            original_revision: null,
            auto_registered: true,
          },
        },
      });
      return {
        id: document.id,
        reservedRevision: 2,
        originalFolderKey: target.folderKey,
        originalFileName: target.fileName,
      };
    }
    if (target.revision === null) throw new ArchiveConflictError("ARCHIVE_CONFLICT");
    if (doc._count.stakeholders || doc._count.activities) {
      throw new ArchiveConflictError("DOCUMENT_LINKED");
    }
    if (doc.archivedAt || doc.archivePendingAt || doc.revision !== target.revision) {
      throw new ArchiveConflictError("ARCHIVE_CONFLICT");
    }
    if (!doc.providerFileId || !doc.providerEtag ||
        doc.providerFileId !== target.fileId || doc.providerEtag !== target.etag) {
      throw new ArchiveConflictError("STALE_FILE");
    }
    const reserve = await tx.document.updateMany({
      where: {
        id: doc.id,
        revision: target.revision,
        archivePendingAt: null,
        archivedAt: null,
      },
      data: { archivePendingAt: new Date(), revision: { increment: 1 } },
    });
    if (reserve.count !== 1) throw new ArchiveConflictError("ARCHIVE_CONFLICT");
    await tx.auditLog.create({
      data: {
        actorId,
        action: "document.archive.requested",
        entityType: "document",
        entityId: doc.id,
        details: {
          source_folder: target.folderKey,
          source_file: target.fileName,
          provider_file_id: target.fileId,
          original_revision: target.revision,
        },
      },
    });
    return {
      id: doc.id,
      reservedRevision: target.revision + 1,
      originalFolderKey: target.folderKey,
      originalFileName: target.fileName,
    };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

/** On WebDAV failure clear the reservation without changing the remote file. */
export async function cancelDocumentArchive(
  reservation: ArchiveReservation,
  actorId: string,
  failureCode: string,
): Promise<void> {
  await prisma.$transaction(async tx => {
    const cleared = await tx.document.updateMany({
      where: {
        id: reservation.id,
        revision: reservation.reservedRevision,
        archivePendingAt: { not: null },
        archivedAt: null,
      },
      data: { archivePendingAt: null, revision: { increment: 1 } },
    });
    if (cleared.count !== 1) throw new ArchiveConflictError("ARCHIVE_CONFLICT");
    await tx.auditLog.create({
      data: {
        actorId, action: "document.archive.failed",
        entityType: "document", entityId: reservation.id,
        details: {
          source_folder: reservation.originalFolderKey,
          source_file: reservation.originalFileName,
          failure_code: failureCode,
        },
      },
    });
  });
}

/** Keep all history and versions in PostgreSQL after moving the remote file. */
export async function completeDocumentArchive(
  reservation: ArchiveReservation,
  archiveName: string,
  actorId: string,
): Promise<void> {
  await prisma.$transaction(async tx => {
    const updated = await tx.document.updateMany({
      where: {
        id: reservation.id,
        revision: reservation.reservedRevision,
        archivePendingAt: { not: null },
        archivedAt: null,
      },
      data: {
        folderKey: ARCHIVED_DOCUMENT_FOLDER_KEY,
        fileName: archiveName,
        archivePendingAt: null,
        archivedAt: new Date(),
        archivedById: actorId,
        archivedFromFolderKey: reservation.originalFolderKey,
        archivedFromFileName: reservation.originalFileName,
        revision: { increment: 1 },
      },
    });
    if (updated.count !== 1) throw new ArchiveConflictError("ARCHIVE_CONFLICT");
    // Remove the old cached location after a confirmed WebDAV MOVE.
    // The server must already have the additive index migration when enabled.
    if (process.env.CTIS_DOCUMENT_INDEX_ENABLED === "true") {
      await tx.nextcloudFileIndex.deleteMany({
        where: {
          folderKey: reservation.originalFolderKey,
          fileName: reservation.originalFileName,
        },
      });
    }
    await tx.auditLog.create({
      data: {
        actorId, action: "document.archive.completed",
        entityType: "document", entityId: reservation.id,
        message: "File moved to the recoverable Nextcloud archive; no permanent deletion.",
        details: {
          source_folder: reservation.originalFolderKey,
          source_file: reservation.originalFileName,
          archive_folder: "Arsip Terhapus",
          archive_file: archiveName,
        },
      },
    });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
