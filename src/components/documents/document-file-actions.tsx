"use client";

import { useState } from "react";

import { Icon } from "@/components/ui/icon";
import { makeDocumentArchiveRequest } from "@/modules/documents/archive-request";
import type { DocumentManagedFile } from "@/modules/documents/registry-types";
import type { DocumentFile } from "@/modules/documents/catalog";

export type DocumentFileActionScopes = {
  viewEnabled: boolean;
  archiveEnabled: boolean;
  ndaRead: boolean;
  stakeholderRead: boolean;
  internalRead: boolean;
  ndaWrite: boolean;
  stakeholderWrite: boolean;
  internalWrite: boolean;
};

type ListedFile = DocumentFile & Partial<Pick<DocumentManagedFile, "registry_status" | "registry">>;

export function documentFileUrl(folderKey: string, fileName: string, mode: "preview" | "download", documentId?: string): string {
  return "/api/v1/documents/nextcloud/file?folder=" + encodeURIComponent(folderKey)
    + "&file=" + encodeURIComponent(fileName) + "&mode=" + mode + (documentId ? "&document=" + encodeURIComponent(documentId) : "");
}

export function DocumentFileActions({
  folderKey, file, allowRead, allowArchive, showPreview = true, onPreview, onArchived,
}: {
  folderKey: string;
  file: ListedFile;
  allowRead: boolean;
  allowArchive: boolean;
  showPreview?: boolean;
  onPreview?: () => void;
  onArchived: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const isPdf = file.name.toLowerCase().endsWith(".pdf");
  const canDownload = /\.(pdf|docx|xlsx|pptx)$/i.test(file.name);
  const canArchive =
    (file.registry_status === "unregistered" || file.registry_status === "unlinked") &&
    !!file.fileId && !!file.etag;

  async function archive() {
    if (!allowArchive || !canArchive || busy) return;
    const confirmation = window.prompt(
      'File akan dipindahkan ke "Arsip Terhapus" dalam Nextcloud, bukan dihapus permanen.\n'
      + 'Dokumen: ' + file.name + '\n'
      + (file.registry_status === "unregistered"
        ? 'Metadata minimum akan dicatat otomatis sebelum pengarsipan.\n'
        : '')
      + '\nKetik HAPUS untuk melanjutkan:',
    );
    if (confirmation !== "HAPUS") return;
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/v1/documents/nextcloud/archive", {
        method: "POST",
        cache: "no-store",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(makeDocumentArchiveRequest(folderKey, file, confirmation)),
      });
      const result = await response.json() as { error?: { message: string }; warning?: string };
      if (!response.ok) throw new Error(result.error?.message ?? "Gagal mengarsipkan file.");
      onArchived(result.warning ??
        'File dipindahkan ke "Arsip Terhapus" di Nextcloud, bukan dihapus permanen.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Gagal mengarsipkan file.");
    } finally {
      setBusy(false);
    }
  }

  if (file.kind !== "file") return <>—</>;
  return (
    <div className="documents-file-actions">
      {allowRead && canDownload ? (
        <>
          {isPdf && showPreview && onPreview ? <button type="button" className="action-button secondary" disabled={busy}
            onClick={onPreview} title="Pratinjau PDF di dalam JUSTCTIS">
            <Icon name="eye" />Lihat
          </button> : null}
          <a className="action-button documents-download-button"
            href={documentFileUrl(folderKey, file.name, "download", file.registry?.id)}
            title="Unduh melalui JUSTCTIS tanpa membuka Nextcloud">
            <Icon name="download" />Unduh
          </a>
        </>
      ) : null}
      {allowArchive ? <button type="button"
        className="action-button documents-archive-button"
        onClick={() => void archive()} disabled={busy || !canArchive}
        title={file.registry_status === "linked"
          ? "Lepaskan relasi stakeholder dan kegiatan terlebih dahulu."
          : !canArchive ? "File memerlukan pemeriksaan atau tidak memiliki identitas Nextcloud yang lengkap."
          : file.registry_status === "unregistered"
            ? "Catat metadata minimum otomatis, lalu pindahkan ke Arsip Terhapus."
            : "Pindahkan ke Arsip Terhapus."}>
        <Icon name="trash" />{busy ? "Memindahkan..." : "Hapus"}
      </button> : null}
      {error ? <small className="documents-action-error" role="alert">{error}</small> : null}
    </div>
  );
}
