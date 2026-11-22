/** Fixed CTIS document taxonomy; these labels mirror the Nextcloud folders exactly. */
export type DocumentGroupKey = "stakeholder" | "internal";
export type DocumentFolder = { key: string; label: string; group: DocumentGroupKey; groupLabel: string };
export type DocumentFile = { name: string; kind: "file" | "folder"; size: number | null; modifiedAt: string | null; mimeType: string | null; etag: string | null; fileId: string | null };

export const documentGroups: ReadonlyArray<{ key: DocumentGroupKey; label: string; folders: ReadonlyArray<{ key: string; label: string }> }> = [
  { key: "stakeholder", label: "Dokumen Stakeholder", folders: [
    { key: "nda-pks", label: "NDA - Perjanjian Kerja Sama" },
    { key: "bast-akun", label: "BAST Akun" },
    { key: "form-narahubung", label: "Form Narahubung" },
    { key: "form-registrasi", label: "Form Registrasi" },
    { key: "surat-permohonan", label: "Surat Permohonan" },
    { key: "laporan-implementasi", label: "Laporan Pelaksanaan Implementasi" },
  ] },
  { key: "internal", label: "Dokumen Internal", folders: [
    { key: "notula-kegiatan", label: "Notula Kegiatan" },
    { key: "sop", label: "SOP" },
    { key: "proses-bisnis", label: "Proses Bisnis" },
    { key: "juknis", label: "Petunjuk Teknis (Juknis)" },
    { key: "bahan-paparan", label: "Bahan Paparan" },
    { key: "laporan-lainnya", label: "Laporan Lainnya" },
  ] },
];

export function resolveDocumentFolder(key: string): DocumentFolder | null {
  for (const group of documentGroups) {
    const folder = group.folders.find((item) => item.key === key);
    if (folder) return { key: folder.key, label: folder.label, group: group.key, groupLabel: group.label };
  }
  return null;
}
