import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { readRemoteDocumentProperties, resolveFileActionTarget } from "@/modules/documents/nextcloud-file-actions";
import { completeIdentity } from "@/modules/documents/identity-policy";

export type ReplacementTarget = { documentId: string; folderKey: string; fileName: string; expectedRevision: number };
export type ReplacementConfirmation = ReplacementTarget & { candidateFileId: string; candidateEtag: string; reason: string };
export type ReplacementReview = {
  document_id: string; file_name: string; revision: number; title: string;
  previous: { file_id: string; etag: string; version: number | null };
  candidate: { file_id: string; etag: string; size: number | null; modified_at: string | null };
  kind: "new_file_id" | "new_etag";
};
export class ReplacementError extends Error {
  constructor(readonly status: 400 | 404 | 409, readonly code: string, message: string) {
    super(message);
    this.name = "ReplacementError";
  }
}
const invalid = () => new ReplacementError(400, "INVALID_INPUT", "Data tinjauan tidak valid.");
const conflict = () => new ReplacementError(409, "REVISION_CONFLICT", "Dokumen sudah berubah. Buka ulang profil dan lakukan pemeriksaan lagi.");

export function parseReplacementRequest(value: unknown): { mode: "review"; target: ReplacementTarget } | { mode: "confirm"; target: ReplacementConfirmation } {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw invalid();
  const body = value as Record<string, unknown>;
  const mode = body.mode;
  if (mode !== "review" && mode !== "confirm") throw invalid();
  const allowed = ["mode", "document_id", "folder_key", "file_name", "expected_revision",
    ...(mode === "confirm" ? ["candidate_file_id", "candidate_etag", "reason", "confirmed"] : [])];
  if (Object.keys(body).some(key => !allowed.includes(key)) ||
      typeof body.document_id !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(body.document_id) ||
      typeof body.folder_key !== "string" || typeof body.file_name !== "string" ||
      body.file_name !== body.file_name.normalize("NFC") ||
      typeof body.expected_revision !== "number" || !Number.isSafeInteger(body.expected_revision) ||
      body.expected_revision < 1 || body.expected_revision > 1000000) throw invalid();
  resolveFileActionTarget(body.folder_key, body.file_name);
  const target = { documentId: body.document_id, folderKey: body.folder_key, fileName: body.file_name, expectedRevision: body.expected_revision };
  if (mode === "review") return { mode, target };
  if (body.confirmed !== true || typeof body.candidate_file_id !== "string" ||
      typeof body.candidate_etag !== "string" || !completeIdentity(body.candidate_file_id, body.candidate_etag) ||
      typeof body.reason !== "string" || body.reason.trim().length < 5 || body.reason.trim().length > 500 ||
      /[\u0000-\u001f\u007f]/u.test(body.reason)) throw invalid();
  return { mode, target: { ...target, candidateFileId: body.candidate_file_id, candidateEtag: body.candidate_etag, reason: body.reason.trim() } };
}

async function readCurrent(target: ReplacementTarget) {
  const source = await prisma.document.findUnique({
    where: { id: target.documentId },
    select: { id: true, title: true, folderKey: true, fileName: true, revision: true,
      archivedAt: true, archivePendingAt: true, providerFileId: true, providerEtag: true,
      versions: { orderBy: { versionNumber: "desc" }, take: 1, select: { versionNumber: true } } },
  });
  if (!source || source.archivedAt || source.archivePendingAt || source.folderKey !== target.folderKey ||
      source.fileName !== target.fileName) throw new ReplacementError(404, "NOT_REGISTERED", "Dokumen tidak ditemukan pada lokasi ini atau sedang diarsipkan.");
  if (source.revision !== target.expectedRevision) throw conflict();
  if (!completeIdentity(source.providerFileId, source.providerEtag)) throw new ReplacementError(409, "IDENTITY_UNAVAILABLE", "Identitas lama belum lengkap. Pemulihan identitas membutuhkan pemeriksaan terpisah.");
  const candidate = await readRemoteDocumentProperties(source.folderKey, source.fileName);
  if (!completeIdentity(candidate.fileId, candidate.etag)) throw new ReplacementError(409, "IDENTITY_UNAVAILABLE", "Identitas file baru tidak dapat diverifikasi.");
  if (candidate.fileId === source.providerFileId && candidate.etag === source.providerEtag) {
    throw new ReplacementError(409, "UNCHANGED", "File ID dan ETag masih sama. Tidak ada versi atau penggantian yang perlu disetujui.");
  }
  return { source, candidate };
}
export async function previewReplacement(target: ReplacementTarget): Promise<ReplacementReview> {
  const { source, candidate } = await readCurrent(target);
  return {
    document_id: source.id, file_name: source.fileName, revision: source.revision, title: source.title,
    previous: { file_id: source.providerFileId!, etag: source.providerEtag!, version: source.versions[0]?.versionNumber ?? null },
    candidate: { file_id: candidate.fileId!, etag: candidate.etag!, size: candidate.size, modified_at: candidate.modifiedAt },
    kind: source.providerFileId === candidate.fileId ? "new_etag" : "new_file_id",
  };
}

export async function confirmReplacement(input: ReplacementConfirmation, actorId: string) {
  const { source, candidate } = await readCurrent(input);
  if (candidate.fileId !== input.candidateFileId || candidate.etag !== input.candidateEtag) {
    throw new ReplacementError(409, "CANDIDATE_CHANGED", "File kandidat berubah sejak pratinjau. Periksa ulang.");
  }
  const observedAt = new Date();
  return prisma.$transaction(async tx => {
    // Do not take over a current or historical identity associated with another record.
    const [owner, historicalOwner, latest] = await Promise.all([
      tx.document.findUnique({ where: { providerFileId: input.candidateFileId }, select: { id: true } }),
      tx.documentVersion.findFirst({ where: { providerFileId: input.candidateFileId, documentId: { not: source.id } }, select: { id: true } }),
      tx.documentVersion.findFirst({ where: { documentId: source.id }, orderBy: { versionNumber: "desc" } }),
    ]);
    if ((owner && owner.id !== source.id) || historicalOwner) {
      throw new ReplacementError(409, "IDENTITY_IN_USE", "File kandidat sudah menjadi bagian dari riwayat dokumen lain.");
    }
    const updated = await tx.document.updateMany({
      where: { id: source.id, folderKey: source.folderKey, fileName: source.fileName,
        revision: source.revision, providerFileId: source.providerFileId, providerEtag: source.providerEtag,
        archivedAt: null, archivePendingAt: null },
      data: { providerFileId: input.candidateFileId, providerEtag: input.candidateEtag, revision: { increment: 1 } },
    });
    if (updated.count !== 1) throw conflict();
    let version = latest?.versionNumber ?? 0;
    // Preserve a previously accepted identity even for legacy records without
    // a matching version row. Unknown historical size/type remain null.
    if (!latest || latest.providerFileId !== source.providerFileId || latest.providerEtag !== source.providerEtag) {
      await tx.documentVersion.create({ data: {
        documentId: source.id, versionNumber: ++version,
        providerFileId: source.providerFileId, providerEtag: source.providerEtag, observedAt,
      } });
    }
    await tx.documentVersion.create({ data: {
      documentId: source.id, versionNumber: ++version,
      providerFileId: candidate.fileId, providerEtag: candidate.etag,
      sizeBytes: candidate.size === null ? null : BigInt(candidate.size), mimeType: candidate.mimeType, observedAt,
    } });
    const key = { folderKey: source.folderKey, fileName: source.fileName };
    const indexed = { kind: "file", providerFileId: candidate.fileId, providerEtag: candidate.etag,
      sizeBytes: candidate.size === null ? null : BigInt(candidate.size), mimeType: candidate.mimeType,
      modifiedAt: candidate.modifiedAt ? new Date(candidate.modifiedAt) : null, lastSeenAt: observedAt };
    await tx.nextcloudFileIndex.upsert({ where: { folderKey_fileName: key }, create: { ...key, ...indexed }, update: indexed });
    await tx.auditLog.create({ data: {
      actorId, action: "document.version.replacement_accepted", entityType: "document", entityId: source.id,
      details: { folder_key: source.folderKey, file_name: source.fileName, reason: input.reason,
        previous_file_id: source.providerFileId, previous_etag: source.providerEtag,
        new_file_id: candidate.fileId, new_etag: candidate.etag, version,
        revision_before: source.revision, revision_after: source.revision + 1 },
    } });
    return { id: source.id, revision: source.revision + 1, version };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
