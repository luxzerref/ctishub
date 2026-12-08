import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { resolveDocumentFolder, type DocumentFile } from "@/modules/documents/catalog";
import { listDocumentsFromNextcloud, NextcloudError } from "@/modules/documents/nextcloud";
import { decorateNextcloudListing, registryInclude } from "@/modules/documents/registry";
import type { DocumentManagedFile } from "@/modules/documents/registry-types";
import { planSameFolderRenames } from "@/modules/documents/identity-policy";

export type IndexHealth = "never" | "ok" | "error";
export type IndexSnapshot = {
  files: DocumentFile[] | DocumentManagedFile[];
  status: IndexHealth;
  last_synced_at: string | null;
  last_error_code: string | null;
  metadata_enabled: boolean;
};

export class DocumentIndexError extends Error {
  constructor(readonly code: "INVALID_FOLDER" | "INCOMPLETE_LISTING" | "INDEX_FAILED") {
    super(code);
    this.name = "DocumentIndexError";
  }
}
function checkedFolder(folderKey: string): void {
  if (!resolveDocumentFolder(folderKey)) throw new DocumentIndexError("INVALID_FOLDER");
}
function safeSize(size: bigint | null): number | null {
  return size !== null && size >= 0n && size <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(size) : null;
}
function asIndexedFile(row: {
  fileName: string; kind: string; sizeBytes: bigint | null; modifiedAt: Date | null;
  mimeType: string | null; providerFileId: string | null; providerEtag: string | null;
}): DocumentFile {
  return {
    name: row.fileName,
    kind: row.kind === "folder" ? "folder" : "file",
    size: safeSize(row.sizeBytes),
    modifiedAt: row.modifiedAt?.toISOString() ?? null,
    mimeType: row.mimeType,
    etag: row.providerEtag,
    fileId: row.providerFileId,
  };
}

/**
 * This is the ONLY data source used by the indexed Pusat Dokumen list/detail.
 * There is no WebDAV call on this read path. If a scan has never succeeded,
 * registered documents remain visible but are explicitly UNVERIFIED rather
 * than silently marked as missing.
 */
export async function listIndexedDocuments(
  folderKey: string,
  includeMetadata: boolean,
): Promise<IndexSnapshot> {
  checkedFolder(folderKey);
  const [rows, sync, documents] = await Promise.all([
    prisma.nextcloudFileIndex.findMany({
      where: { folderKey },
      orderBy: [{ kind: "asc" }, { fileName: "asc" }],
      take: 750,
    }),
    prisma.nextcloudFolderSync.findUnique({ where: { folderKey } }),
    includeMetadata
      ? prisma.document.findMany({
        where: { folderKey, archivedAt: null },
        include: registryInclude,
        orderBy: [{ fileName: "asc" }, { id: "asc" }],
        take: 1000,
      })
      : Promise.resolve(null),
  ]);
  const items = rows.map(asIndexedFile);
  const files = documents
    ? decorateNextcloudListing(items, documents, { complete: sync?.status === "ok" && !!sync.lastSuccessAt && !!sync.lastAttemptAt, scanStartedAt: sync?.lastAttemptAt ?? undefined })
    : items;
  return {
    files,
    metadata_enabled: includeMetadata,
    status: sync?.status === "ok" || sync?.status === "error" ? sync.status : "never",
    last_synced_at: sync?.lastSuccessAt?.toISOString() ?? null,
    last_error_code: sync?.lastErrorCode ?? null,
  };
}

function toIndexRow(folderKey: string, file: DocumentFile, seen: Date) {
  return {
    folderKey, fileName: file.name, kind: file.kind,
    providerFileId: file.fileId, providerEtag: file.etag,
    sizeBytes: file.size === null ? null : BigInt(file.size),
    mimeType: file.mimeType,
    modifiedAt: file.modifiedAt ? new Date(file.modifiedAt) : null,
    lastSeenAt: seen,
  };
}

function classify(caught: unknown): string {
  if (caught instanceof DocumentIndexError) return caught.code;
  if (caught instanceof NextcloudError) return caught.code;
  return "INDEX_FAILED";
}

/**
 * One complete category scan is published atomically after a successful WebDAV
 * response. Truncated (>=500) and failed scans NEVER wipe prior index rows.
 * A manual sync runs separately from the browser's DB-backed list requests.
 */
export async function synchronizeDocumentFolder(
  folderKey: string,
  actorId: string,
  remoteList: typeof listDocumentsFromNextcloud = listDocumentsFromNextcloud,
  reconcileRenames = false,
): Promise<{ count: number; synced_at: string; skipped: boolean; renamed?: number }> {
  checkedFolder(folderKey);
  const started = new Date();

  let files: DocumentFile[];
  try {
    files = await remoteList(folderKey, process.env, fetch, 30000);
    if (files.length >= 500) throw new DocumentIndexError("INCOMPLETE_LISTING");
  } catch (caught) {
    // Preserve the last successful inventory, and don't let an older failed
    // scan overwrite the result of a newer successful scan.
    await prisma.nextcloudFolderSync.upsert({
      where: { folderKey },
      create: {
        folderKey, status: "error", lastAttemptAt: started, lastErrorCode: classify(caught),
      },
      update: {
        status: "error", lastAttemptAt: started, lastErrorCode: classify(caught),
      },
    }).catch(() => {}); // Original WebDAV error is more useful than failure-status bookkeeping.
    throw caught;
  }

  const synced = new Date();
  return prisma.$transaction(async tx => {
    const checkpoint = await tx.nextcloudFolderSync.findUnique({ where: { folderKey } });
    if (checkpoint?.lastAttemptAt && checkpoint.lastAttemptAt > started) {
      return {
        count: checkpoint.itemsCount ?? 0,
        synced_at: checkpoint.lastSuccessAt?.toISOString() ?? synced.toISOString(),
        skipped: true,
      };
    }
    let renamed = 0;
    if (reconcileRenames) {
      const records = await tx.document.findMany({
        where: { folderKey }, take: 1001,
        select: { id: true, fileName: true, providerFileId: true, providerEtag: true, revision: true,
          archivedAt: true, archivePendingAt: true, updatedAt: true },
      });
      for (const { record, candidate } of planSameFolderRenames(records, files, started)) {
        const updated = await tx.document.updateMany({
          where: { id: record.id, folderKey, fileName: record.fileName,
            providerFileId: record.providerFileId, providerEtag: record.providerEtag,
            revision: record.revision, archivedAt: null, archivePendingAt: null },
          data: { fileName: candidate.name, revision: { increment: 1 } },
        });
        if (updated.count !== 1) throw new DocumentIndexError("INDEX_FAILED");
        await tx.auditLog.create({ data: {
          actorId, action: "document.registry.rename_reconciled", entityType: "document", entityId: record.id,
          details: { folder_key: folderKey, old_file_name: record.fileName, new_file_name: candidate.name,
            provider_file_id: record.providerFileId, revision_before: record.revision, revision_after: record.revision + 1 },
        } });
        renamed++;
      }
    }
    await tx.nextcloudFileIndex.deleteMany({ where: { folderKey } });
    if (files.length) {
      await tx.nextcloudFileIndex.createMany({
        data: files.map(file => toIndexRow(folderKey, file, synced)),
      });
    }
    await tx.nextcloudFolderSync.upsert({
      where: { folderKey },
      create: {
        folderKey, status: "ok", lastAttemptAt: started,
        lastSuccessAt: synced, itemsCount: files.length, lastErrorCode: null,
      },
      update: {
        status: "ok", lastAttemptAt: started,
        lastSuccessAt: synced, itemsCount: files.length, lastErrorCode: null,
      },
    });
    await tx.auditLog.create({
      data: {
        actorId,
        action: "document.index.sync.completed",
        entityType: "document_folder",
        entityId: folderKey,
        details: { folder_key: folderKey, count: files.length, source: "nextcloud_webdav" },
      },
    });
    return { count: files.length, synced_at: synced.toISOString(), skipped: false, ...(reconcileRenames ? { renamed } : {}) };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

/**
 * After a successful CTIS PUT we already know that the file exists. Add a
 * conservative entry immediately without claiming a stable file ID or ETag.
 * A later complete sync will fill in the provider identity.
 */
export async function recordUploadedIndexFile(
  folderKey: string,
  fileName: string,
  sizeBytes: number,
): Promise<void> {
  checkedFolder(folderKey);
  if (!Number.isSafeInteger(sizeBytes) || sizeBytes < 0) throw new DocumentIndexError("INDEX_FAILED");
  await prisma.nextcloudFileIndex.upsert({
    where: { folderKey_fileName: { folderKey, fileName } },
    create: {
      folderKey, fileName, kind: "file",
      providerFileId: null, providerEtag: null,
      sizeBytes: BigInt(sizeBytes), lastSeenAt: new Date(),
    },
    update: {
      kind: "file", providerFileId: null, providerEtag: null,
      sizeBytes: BigInt(sizeBytes), modifiedAt: null, lastSeenAt: new Date(),
    },
  });
}
