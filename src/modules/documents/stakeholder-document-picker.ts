import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { assertUserPermission } from "@/modules/auth/authorization";
import { resolveDocumentFolder } from "@/modules/documents/catalog";
import { completeIdentity, indexProvesMissing } from "@/modules/documents/identity-policy";
import { readRemoteDocumentProperties, resolveFileActionTarget } from "@/modules/documents/nextcloud-file-actions";
import type { AttachDocumentInput, AttachDocumentResult, DocumentCandidate } from "@/modules/documents/stakeholder-document-picker-types";

export class AttachDocumentError extends Error {
  constructor(readonly status: 400 | 404 | 409 | 422 | 503, readonly code: string, message: string) {
    super(message);
    this.name = "AttachDocumentError";
  }
}
const stale = () => new AttachDocumentError(409, "CANDIDATE_CHANGED", "Dokumen atau identitas file berubah. Muat ulang pilihan, sinkronkan atau tinjau dokumen di Pusat Dokumen.");
const unavailable = () => new AttachDocumentError(404, "STAKEHOLDER_NOT_FOUND", "Stakeholder tidak ditemukan atau sudah diarsipkan.");
const invalid = () => new AttachDocumentError(400, "INVALID_INPUT", "Pilihan dokumen tidak valid.");
const identityInUse = () => new AttachDocumentError(409, "IDENTITY_IN_USE", "File sudah memiliki registrasi atau riwayat dokumen lain. Perbaiki tautan di Pusat Dokumen, jangan registrasikan ulang.");
const idPattern = /^[A-Za-z0-9_-]{1,64}$/;

export function stakeholderDocumentLinkPermissions(folderKey: string): string[] {
  const folder = resolveDocumentFolder(folderKey);
  if (!folder || folder.group !== "stakeholder") throw invalid();
  return ["documents:read", "administration:manage-master-data", "stakeholders:read", "activities:read",
    ...(folder.key === "nda-pks" ? ["stakeholder-nda:read", "stakeholder-nda:create"] : ["stakeholders:update"])];
}
function supportedName(folder: string, name: string): boolean {
  try { return name === resolveFileActionTarget(folder, name).filename; }
  catch { return false; }
}

export function parseAttachDocument(value: unknown): AttachDocumentInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw invalid();
  const row = value as Record<string, unknown>;
  const keys = ["document_id", "expected_revision", "folder_key", "file_name", "file_id", "etag", "confirmed"];
  if (Object.keys(row).length !== keys.length || Object.keys(row).some(key => !keys.includes(key)) ||
      row.confirmed !== true ||
      typeof row.folder_key !== "string" || typeof row.file_name !== "string" ||
      typeof row.file_id !== "string" || typeof row.etag !== "string" ||
      !completeIdentity(row.file_id, row.etag) || !supportedName(row.folder_key, row.file_name)) throw invalid();
  stakeholderDocumentLinkPermissions(row.folder_key);
  if (row.document_id === null) {
    if (row.expected_revision !== null) throw invalid();
  } else if (typeof row.document_id !== "string" || !idPattern.test(row.document_id) ||
      typeof row.expected_revision !== "number" || !Number.isSafeInteger(row.expected_revision) ||
      row.expected_revision < 1 || row.expected_revision > 1000000) throw invalid();
  return {
    documentId: row.document_id as string | null,
    expectedRevision: row.expected_revision as number | null,
    folderKey: row.folder_key, fileName: row.file_name, fileId: row.file_id, etag: row.etag,
  };
}

type CandidateClient = Pick<Prisma.TransactionClient, "document" | "stakeholder" | "nextcloudFileIndex" | "documentVersion">;
async function requireActiveStakeholder(client: CandidateClient, stakeholderId: string) {
  const stakeholder = await client.stakeholder.findFirst({
    where: { id: stakeholderId, archivedAt: null }, select: { id: true },
  });
  if (!stakeholder) throw unavailable();
}

export async function listStakeholderDocumentCandidates(stakeholderId: string, folderKey: string): Promise<DocumentCandidate[]> {
  stakeholderDocumentLinkPermissions(folderKey);
  await requireActiveStakeholder(prisma, stakeholderId);
  const useIndex = process.env.CTIS_DOCUMENT_INDEX_ENABLED === "true";
  const [records, indexed, sync] = await Promise.all([
    prisma.document.findMany({
      where: { folderKey }, take: 1001,
      select: {
        id: true, title: true, fileName: true, referenceNumber: true, documentDate: true,
        revision: true, providerFileId: true, providerEtag: true, archivedAt: true, archivePendingAt: true, updatedAt: true,
        stakeholders: { where: { stakeholderId }, select: { stakeholderId: true } },
        _count: { select: { stakeholders: true } },
      },
    }),
    useIndex ? prisma.nextcloudFileIndex.findMany({
      where: { folderKey }, take: 751,
      select: { fileName: true, kind: true, providerFileId: true, providerEtag: true },
    }) : Promise.resolve([]),
    useIndex ? prisma.nextcloudFolderSync.findUnique({ where: { folderKey } }) : Promise.resolve(null),
  ]);
  if (records.length > 1000 || indexed.length > 750) {
    throw new AttachDocumentError(422, "LIST_LIMIT", "Kategori terlalu besar untuk pemilih dokumen. Gunakan registrasi metadata di Pusat Dokumen.");
  }
  const byName = new Map(indexed.map(file => [file.fileName, file]));
  const occupied = new Set(records.map(record => record.fileName));
  const candidates: DocumentCandidate[] = records.filter(record => !record.archivedAt).map(record => {
    const cached = byName.get(record.fileName);
    const blocked = record.archivePendingAt ? "Sedang diarsipkan."
      : !supportedName(folderKey, record.fileName) ? "Format atau nama file tidak didukung."
      : !completeIdentity(record.providerFileId, record.providerEtag) ? "Identitas awal belum lengkap; periksa di Pusat Dokumen."
      : cached && (cached.kind !== "file" ||
        (cached.providerFileId && cached.providerFileId !== record.providerFileId) ||
        (cached.providerEtag && cached.providerEtag !== record.providerEtag))
        ? "Identitas berubah; tinjau atau perbaiki tautan di Pusat Dokumen."
      : !cached && indexProvesMissing(sync, record.updatedAt) ? "File belum ditemukan pada sinkronisasi terakhir." : null;
    return {
      document_id: record.id, expected_revision: record.revision, folder_key: folderKey,
      file_name: record.fileName, title: record.title, reference_number: record.referenceNumber,
      document_date: record.documentDate?.toISOString().slice(0, 10) ?? null,
      file_id: record.providerFileId, etag: record.providerEtag, linked_count: record._count.stakeholders,
      already_linked: record.stakeholders.length > 0, blocked_reason: blocked,
    };
  });
  const freeFiles = indexed.filter(file => file.kind === "file" && !occupied.has(file.fileName));
  const ids = [...new Set(freeFiles.flatMap(file => file.providerFileId ? [file.providerFileId] : []))];
  // Do not offer a renamed/moved/historical identity as a brand new record.
  // Only identity membership is read; no metadata from other categories is returned.
  const [owners, history] = ids.length ? await Promise.all([
    prisma.document.findMany({ where: { providerFileId: { in: ids } }, select: { providerFileId: true } }),
    prisma.documentVersion.findMany({ where: { providerFileId: { in: ids } }, distinct: ["providerFileId"], select: { providerFileId: true } }),
  ]) : [[], []];
  const owned = new Set([...owners, ...history].map(row => row.providerFileId));
  for (const file of freeFiles) {
    candidates.push({
      document_id: null, expected_revision: null, folder_key: folderKey, file_name: file.fileName,
      title: file.fileName, reference_number: null, document_date: null,
      file_id: file.providerFileId, etag: file.providerEtag, linked_count: 0, already_linked: false,
      blocked_reason: !supportedName(folderKey, file.fileName) ? "Format atau nama file tidak didukung."
        : !completeIdentity(file.providerFileId, file.providerEtag) ? "Sinkronkan kategori di Pusat Dokumen untuk memperoleh identitas file."
        : owned.has(file.providerFileId) ? "Identitas sudah terkait dokumen lain; gunakan perbaikan tautan." : null,
    });
  }
  return candidates.sort((a, b) => Number(a.already_linked || !!a.blocked_reason) - Number(b.already_linked || !!b.blocked_reason)
    || a.title.localeCompare(b.title, "id") || a.file_name.localeCompare(b.file_name, "id"));
}

async function inspectCandidate(client: CandidateClient, stakeholderId: string, input: AttachDocumentInput) {
  await requireActiveStakeholder(client, stakeholderId);
  const existing = await client.document.findUnique({
    where: { folderKey_fileName: { folderKey: input.folderKey, fileName: input.fileName } },
    select: {
      id: true, revision: true, providerFileId: true, providerEtag: true,
      archivedAt: true, archivePendingAt: true,
      stakeholders: { where: { stakeholderId }, select: { stakeholderId: true } },
    },
  });
  if (existing) {
    if (existing.archivedAt || existing.archivePendingAt ||
        (input.documentId && existing.id !== input.documentId) ||
        existing.providerFileId !== input.fileId || existing.providerEtag !== input.etag) throw stale();
    // Network retry for the exact same link is a no-op, even after revision increment.
    if (existing.stakeholders.length) return { existing, alreadyLinked: true as const };
    if (!input.documentId || existing.revision !== input.expectedRevision) throw stale();
    return { existing, alreadyLinked: false as const };
  }
  if (input.documentId) throw stale();
  if (process.env.CTIS_DOCUMENT_INDEX_ENABLED !== "true") {
    throw new AttachDocumentError(503, "INDEX_DISABLED", "Registrasi dari indeks belum aktif. Registrasikan file di Pusat Dokumen.");
  }
  const cached = await client.nextcloudFileIndex.findUnique({
    where: { folderKey_fileName: { folderKey: input.folderKey, fileName: input.fileName } },
    select: { kind: true, providerFileId: true, providerEtag: true },
  });
  if (!cached || cached.kind !== "file" || cached.providerFileId !== input.fileId || cached.providerEtag !== input.etag) throw stale();
  const [owner, historical] = await Promise.all([
    client.document.findUnique({ where: { providerFileId: input.fileId }, select: { id: true } }),
    client.documentVersion.findFirst({ where: { providerFileId: input.fileId }, select: { id: true } }),
  ]);
  if (owner || historical) throw identityInUse();
  return { existing: null, alreadyLinked: false as const };
}

export async function attachStakeholderDocument(stakeholderId: string, input: AttachDocumentInput, actorId: string): Promise<AttachDocumentResult> {
  const permissions = stakeholderDocumentLinkPermissions(input.folderKey);
  // Check the indexed/registered candidate first, never scan the whole cloud.
  const before = await inspectCandidate(prisma, stakeholderId, input);
  const remote = before.alreadyLinked ? null : await readRemoteDocumentProperties(input.folderKey, input.fileName);
  if (remote && (remote.kind !== "file" || remote.name !== input.fileName ||
      remote.fileId !== input.fileId || remote.etag !== input.etag)) throw stale();
  return prisma.$transaction(async tx => {
    for (const permission of permissions) await assertUserPermission(tx, actorId, permission);
    const { existing, alreadyLinked } = await inspectCandidate(tx, stakeholderId, input);
    if (alreadyLinked && existing) return { id: existing.id, revision: existing.revision, created: false, already_linked: true };
    if (!remote) throw stale();
    let id: string;
    let revision: number;
    const created = !existing;
    if (existing) {
      const result = await tx.document.updateMany({
        where: { id: existing.id, folderKey: input.folderKey, fileName: input.fileName,
          revision: input.expectedRevision!, providerFileId: input.fileId, providerEtag: input.etag,
          archivedAt: null, archivePendingAt: null },
        data: { revision: { increment: 1 } },
      });
      if (result.count !== 1) throw stale();
      id = existing.id;
      revision = existing.revision + 1;
      await tx.documentStakeholder.create({ data: { documentId: id, stakeholderId } });
    } else {
      const record = await tx.document.create({
        data: {
          folderKey: input.folderKey, fileName: input.fileName, title: input.fileName,
          providerFileId: input.fileId, providerEtag: input.etag, createdById: actorId,
          stakeholders: { create: { stakeholderId } },
          versions: { create: { versionNumber: 1, providerFileId: input.fileId, providerEtag: input.etag,
            sizeBytes: remote.size === null ? null : BigInt(remote.size), mimeType: remote.mimeType } },
        },
        select: { id: true, revision: true },
      });
      id = record.id; revision = record.revision;
    }
    await tx.auditLog.create({ data: {
      actorId, action: "document.registry.stakeholder_attached", entityType: "document", entityId: id,
      details: { stakeholder_id: stakeholderId, folder_key: input.folderKey, file_name: input.fileName,
        source: "document_center", registration_created: created, revision_after: revision },
    } });
    return { id, revision, created, already_linked: false };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
