import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { resolveDocumentFolder, type DocumentFile } from "@/modules/documents/catalog";
import { listDocumentsFromNextcloud } from "@/modules/documents/nextcloud";
import { readRemoteDocumentProperties } from "@/modules/documents/nextcloud-file-actions";
import type { DocumentManagedFile, DocumentRegistryInput, DocumentRegistrySummary, DocumentRegistryStatus } from "@/modules/documents/registry-types";
import { RegistryError } from "@/modules/documents/registry-validation";

/**
 * Nextcloud stays the source of file bytes. No file contents are stored here.
 * A document record is one storage file; its join rows can refer to many
 * stakeholders and activities without making duplicate Nextcloud files.
 */
export const registryInclude = {
  stakeholders: {
    include: { stakeholder: { select: { id: true, code: true, name: true } } },
  },
  activities: {
    include: { activity: { select: { id: true, title: true } } },
  },
} satisfies Prisma.DocumentInclude;

export type RegistryRecord = Prisma.DocumentGetPayload<{ include: typeof registryInclude }>;

export function summarizeRegistry(record: RegistryRecord): DocumentRegistrySummary {
  return {
    id: record.id,
    title: record.title,
    reference_number: record.referenceNumber,
    document_date: record.documentDate?.toISOString().slice(0, 10) ?? null,
    classification: record.classification,
    notes: record.notes,
    revision: record.revision,
    stakeholders: record.stakeholders.map(({ stakeholder }) => stakeholder)
      .sort((a, b) => a.name.localeCompare(b.name, "id")),
    activities: record.activities.map(({ activity }) => activity)
      .sort((a, b) => a.title.localeCompare(b.title, "id")),
  };
}

/**
 * An ETag/file-id discrepancy means the Nextcloud object may have changed
 * outside CTIS. Never update identities or relations silently.
 */
export function providerIdentityChanged(
  current: Pick<DocumentFile, "fileId" | "etag">,
  stored: { providerFileId: string | null; providerEtag: string | null },
): boolean {
  return (
    !!current.fileId && !!stored.providerFileId && current.fileId !== stored.providerFileId ||
    !!current.etag && !!stored.providerEtag && current.etag !== stored.providerEtag
  );
}

export function decorateNextcloudListing(
  files: DocumentFile[],
  registered: RegistryRecord[],
  options: { complete?: boolean; scanStartedAt?: Date } = {},
): DocumentManagedFile[] {
  const byName = new Map(registered.map(record => [record.fileName, record]));
  const remoteNames = new Set<string>();
  const results: DocumentManagedFile[] = files.map(file => {
    const record = file.kind === "file" ? byName.get(file.name) : null;
    remoteNames.add(file.name);
    const registry = record ? summarizeRegistry(record) : null;
    const registry_status: DocumentRegistryStatus = !record ? "unregistered"
      : record.archivePendingAt ? "archiving"
      : providerIdentityChanged(file, record) ? "changed"
      : !record.providerFileId || !record.providerEtag || !file.fileId || !file.etag ? "unverified"
      : record.stakeholders.length + record.activities.length > 0 ? "linked" : "unlinked";
    return { ...file, registry, registry_status };
  });
  // WebDAV browse currently returns up to 500 items. A truncated listing
  // is not enough evidence to declare other registered files missing.
  for (const record of files.length >= 500 ? [] : registered) {
    if (remoteNames.has(record.fileName)) continue;
    results.push({
      name: record.fileName,
      kind: "file",
      size: null,
      modifiedAt: null,
      mimeType: null,
      etag: null,
      fileId: record.providerFileId,
      registry_status: record.archivePendingAt ? "archiving"
        : options.complete === false || (options.scanStartedAt && record.updatedAt > options.scanStartedAt) ? "unverified" : "missing",
      registry: summarizeRegistry(record),
    });
  }
  return results;
}

export async function listManagedDocuments(folderKey: string): Promise<DocumentManagedFile[]> {
  if (!resolveDocumentFolder(folderKey)) throw new RegistryError(400, "INVALID_FOLDER");
  const remoteFiles = await listDocumentsFromNextcloud(folderKey);
  const documents = await prisma.document.findMany({
    where: { folderKey },
    include: registryInclude,
    orderBy: [{ fileName: "asc" }, { id: "asc" }],
    take: 1000,
  });
  return decorateNextcloudListing(remoteFiles, documents);
}

/** Called after a successful WebDAV upload; never guesses links from filenames. */
export async function registerUploadedFile(
  folderKey: string,
  fileName: string,
  actorId: string,
): Promise<void> {
  const files = await listDocumentsFromNextcloud(folderKey);
  const file = files.find(item => item.kind === "file" && item.name === fileName);
  if (!file) throw new RegistryError(404, "FILE_NOT_FOUND");
  await prisma.$transaction(async tx => {
    const existing = await tx.document.findUnique({
      where: { folderKey_fileName: { folderKey, fileName } },
      select: { id: true },
    });
    if (existing) return;
    const document = await tx.document.create({
      data: {
        folderKey,
        fileName,
        providerFileId: file.fileId || null,
        providerEtag: file.etag || null,
        title: fileName,
        createdById: actorId,
        versions: {
          create: [{
            versionNumber: 1,
            providerFileId: file.fileId || null,
            providerEtag: file.etag || null,
            sizeBytes: file.size === null ? null : BigInt(file.size),
            mimeType: file.mimeType,
          }],
        },
      },
      select: { id: true },
    });
    await tx.auditLog.create({
      data: {
        actorId,
        action: "document.registry.auto_created",
        entityType: "document",
        entityId: document.id,
        details: { folder_key: folderKey, file_name: fileName, source: "ctis_upload" },
      },
    });
  });
}

/**
 * Register and relate an explicitly uploaded file to ONE active stakeholder.
 * Never infer a relationship from the file name. A successful PUT is not
 * rolled back when Nextcloud's subsequent one-file identity lookup times out:
 * the relationship still exists, but identity remains unverified.
 */
export async function registerStakeholderDocumentUpload(
  folderKey: string,
  fileName: string,
  sizeBytes: number,
  stakeholderId: string,
  actorId: string,
): Promise<{ linked: true; identityRecorded: boolean }> {
  const folder = resolveDocumentFolder(folderKey);
  if (!folder || folder.group !== "stakeholder" ||
      !/^[A-Za-z0-9_-]{1,64}$/.test(stakeholderId) ||
      !Number.isSafeInteger(sizeBytes) || sizeBytes < 1) {
    throw new RegistryError(400, "INVALID_INPUT");
  }
  let identity: DocumentFile | null = null;
  try {
    // Single-file Depth:0 PROPFIND, never a slow listing of the entire folder.
    identity = await readRemoteDocumentProperties(folderKey, fileName);
  } catch {
    // The remote PUT already succeeded. Record the link, but DO NOT claim
    // that provider identity has been verified without File ID + ETag.
  }
  const recorded = identity;
  await prisma.$transaction(async tx => {
    const stakeholder = await tx.stakeholder.findFirst({
      where: { id: stakeholderId, archivedAt: null }, select: { id: true },
    });
    if (!stakeholder) throw new RegistryError(404, "REFERENCE_NOT_FOUND");
    const existing = await tx.document.findUnique({
      where: { folderKey_fileName: { folderKey, fileName } },
      select: { id: true },
    });
    if (existing) throw new RegistryError(409, "FILE_ALREADY_REGISTERED");
    const created = await tx.document.create({
      data: {
        folderKey, fileName, title: fileName,
        providerFileId: recorded?.fileId ?? null,
        providerEtag: recorded?.etag ?? null,
        createdById: actorId,
        stakeholders: { create: [{ stakeholderId }] },
        versions: { create: [{
          versionNumber: 1,
          providerFileId: recorded?.fileId ?? null,
          providerEtag: recorded?.etag ?? null,
          sizeBytes: BigInt(sizeBytes),
          mimeType: recorded?.mimeType ?? null,
        }] },
      },
      select: { id: true },
    });
    await tx.auditLog.create({
      data: {
        actorId,
        action: "document.registry.upload_linked_stakeholder",
        entityType: "document",
        entityId: created.id,
        details: {
          folder_key: folderKey,
          file_name: fileName,
          stakeholder_id: stakeholderId,
          identity_recorded: Boolean(recorded?.fileId && recorded?.etag),
        },
      },
    });
  });
  return { linked: true, identityRecorded: Boolean(recorded?.fileId && recorded?.etag) };
}

async function validateLinkedEntities(
  tx: Prisma.TransactionClient,
  input: DocumentRegistryInput,
): Promise<void> {
  const [stakeholderCount, activityCount] = await Promise.all([
    input.stakeholderIds.length
      ? tx.stakeholder.count({ where: { id: { in: input.stakeholderIds }, archivedAt: null } })
      : Promise.resolve(0),
    input.activityIds.length
      ? tx.ctisActivity.count({ where: { id: { in: input.activityIds }, archivedAt: null } })
      : Promise.resolve(0),
  ]);
  if (stakeholderCount !== input.stakeholderIds.length || activityCount !== input.activityIds.length) {
    throw new RegistryError(404, "REFERENCE_NOT_FOUND");
  }
}

type RegistrationResult = { id: string; revision: number; created: boolean };

export async function saveDocumentRegistration(
  input: DocumentRegistryInput,
  actorId: string,
  finalize?: (tx: Prisma.TransactionClient, result: RegistrationResult) => Promise<void>,
): Promise<RegistrationResult> {
  const listing = await listDocumentsFromNextcloud(input.folderKey);
  const file = listing.find(item => item.kind === "file" && item.name === input.fileName);
  if (!file) throw new RegistryError(404, "FILE_NOT_FOUND");

  return prisma.$transaction(async tx => {
    await validateLinkedEntities(tx, input);
    const existing = await tx.document.findUnique({
      where: { folderKey_fileName: { folderKey: input.folderKey, fileName: input.fileName } },
    });
    if (input.expectedDocumentId && existing?.id !== input.expectedDocumentId) throw new RegistryError(409, "REVISION_CONFLICT");
    if (file.fileId) {
      const another = await tx.document.findFirst({
        where: {
          providerFileId: file.fileId || null,
          ...(existing ? { id: { not: existing.id } } : {}),
        },
        select: { id: true },
      });
      if (another) throw new RegistryError(409, "FILE_ALREADY_REGISTERED");
    }
    if (!existing) {
      if (input.expectedRevision !== null) throw new RegistryError(409, "REVISION_CONFLICT");
      const document = await tx.document.create({
        data: {
          folderKey: input.folderKey,
          fileName: input.fileName,
          providerFileId: file.fileId || null,
          providerEtag: file.etag || null,
          title: input.title,
          referenceNumber: input.referenceNumber,
          documentDate: input.documentDate,
          classification: input.classification,
          notes: input.notes,
          createdById: actorId,
          versions: {
            create: [{
              versionNumber: 1,
              providerFileId: file.fileId || null,
              providerEtag: file.etag || null,
              sizeBytes: file.size === null ? null : BigInt(file.size),
              mimeType: file.mimeType,
            }],
          },
          stakeholders: {
            create: input.stakeholderIds.map(stakeholderId => ({ stakeholderId })),
          },
          activities: {
            create: input.activityIds.map(activityId => ({ activityId })),
          },
        },
        select: { id: true, revision: true },
      });
      await tx.auditLog.create({
        data: {
          actorId, action: "document.registry.created",
          entityType: "document", entityId: document.id,
          details: {
            folder_key: input.folderKey, file_name: input.fileName,
            stakeholder_count: input.stakeholderIds.length,
            activity_count: input.activityIds.length,
            stakeholder_ids: input.stakeholderIds,
            activity_ids: input.activityIds,
          },
        },
      });
      const saved = { ...document, created: true };
      await finalize?.(tx, saved);
      return saved;
    }
    if (existing.archivedAt || existing.archivePendingAt) throw new RegistryError(409, "REVISION_CONFLICT");
    if (input.expectedRevision !== existing.revision) throw new RegistryError(409, "REVISION_CONFLICT");
    if (providerIdentityChanged(file, existing)) throw new RegistryError(409, "FILE_CHANGED");
    const result = await tx.document.updateMany({
      where: {
        id: existing.id, revision: existing.revision,
        archivedAt: null, archivePendingAt: null,
      },
      data: {
        title: input.title,
        referenceNumber: input.referenceNumber,
        documentDate: input.documentDate,
        classification: input.classification,
        notes: input.notes,
        revision: { increment: 1 },
      },
    });
    if (result.count !== 1) throw new RegistryError(409, "REVISION_CONFLICT");
    // Retain unchanged join rows: formal NDA metadata can reference them.
    await tx.documentStakeholder.deleteMany({ where: { documentId: existing.id, stakeholderId: { notIn: input.stakeholderIds } } });
    await tx.documentActivity.deleteMany({ where: { documentId: existing.id } });
    if (input.stakeholderIds.length) {
      await tx.documentStakeholder.createMany({
        data: input.stakeholderIds.map(stakeholderId => ({ documentId: existing.id, stakeholderId })),
        skipDuplicates: true,
      });
    }
    if (input.activityIds.length) {
      await tx.documentActivity.createMany({
        data: input.activityIds.map(activityId => ({ documentId: existing.id, activityId })),
      });
    }
    await tx.auditLog.create({
      data: {
        actorId, action: "document.registry.updated",
        entityType: "document", entityId: existing.id,
        details: {
          folder_key: input.folderKey,
          file_name: input.fileName,
          old_revision: existing.revision,
          new_revision: existing.revision + 1,
          stakeholder_count: input.stakeholderIds.length,
          activity_count: input.activityIds.length,
          stakeholder_ids: input.stakeholderIds,
          activity_ids: input.activityIds,
        },
      },
    });
    const saved = { id: existing.id, revision: existing.revision + 1, created: false };
    await finalize?.(tx, saved);
    return saved;
  }, finalize ? { isolationLevel: Prisma.TransactionIsolationLevel.Serializable } : undefined);
}
