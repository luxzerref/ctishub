import type { DocumentFile } from "@/modules/documents/catalog";

export type RegisteredLocator = {
  id: string; fileName: string; providerFileId: string | null; providerEtag: string | null;
  revision: number; archivedAt: Date | null; archivePendingAt: Date | null; updatedAt: Date;
};
export function completeIdentity(fileId: string | null, etag: string | null): boolean {
  return /^\d{1,32}$/.test(fileId ?? "") && /^"[^"\r\n]{1,200}"$/.test(etag ?? "");
}
function safeName(name: string): boolean {
  return name.length > 0 && name.length <= 240 && name === name.normalize("NFC") &&
    !name.startsWith(".") && !/[\\/\u0000-\u001f\u007f%]/u.test(name) &&
    /\.(pdf|docx|xlsx|pptx)$/i.test(name);
}
// Only an unambiguous, unchanged provider object within the same category
// can update its locator automatically. No identity adoption or overwrite.
export function planSameFolderRenames(records: readonly RegisteredLocator[], files: readonly DocumentFile[], scanStartedAt: Date) {
  if (files.length >= 500 || records.length > 1000) return [];
  const occupied = new Set(records.map(record => record.fileName));
  const remoteNames = new Set(files.map(file => file.name));
  if (remoteNames.size !== files.length) return [];
  return records.flatMap(record => {
    if (record.archivedAt || record.archivePendingAt || record.updatedAt > scanStartedAt ||
        remoteNames.has(record.fileName) || !completeIdentity(record.providerFileId, record.providerEtag)) return [];
    const matches = files.filter(file => file.fileId === record.providerFileId);
    if (matches.length !== 1) return [];
    const candidate = matches[0];
    return candidate.kind === "file" && candidate.etag === record.providerEtag &&
      safeName(candidate.name) && !occupied.has(candidate.name) ? [{ record, candidate }] : [];
  });
}
export function indexProvesMissing(
  sync: { status: string; lastAttemptAt: Date | null; lastSuccessAt: Date | null } | null,
  updatedAt: Date,
): boolean {
  return !!sync && sync.status === "ok" && !!sync.lastSuccessAt && !!sync.lastAttemptAt &&
    sync.lastAttemptAt >= updatedAt;
}
