"use client";

import { useEffect, useState } from "react";

import { Icon } from "@/components/ui/icon";
import { documentFileUrl } from "@/components/documents/document-file-actions";

type PreviewState =
  | { status: "loading"; url: null }
  | { status: "ready"; url: string }
  | { status: "error"; url: null; message: string };

/**
 * The PDF request is independent of the document metadata/index request.
 * Fetching the same-origin authorized proxy into a browser Blob allows us
 * to distinguish an actual 502/error from a PDF iframe's opaque onLoad.
 * Blob URLs are revoked on unmount or retry.
 */
export function DocumentPdfPreview({
  folderKey, fileName, documentId,
}: {
  folderKey: string;
  fileName: string;
  documentId?: string;
}) {
  const [attempt, setAttempt] = useState(0);
  const [preview, setPreview] = useState<PreviewState>({ status: "loading", url: null });
  const [rendered, setRendered] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let blobUrl: string | null = null;
    setPreview({ status: "loading", url: null });
    setRendered(false);

    async function fetchPreview() {
      try {
        const response = await fetch(documentFileUrl(folderKey, fileName, "preview", documentId), {
          cache: "no-store",
          credentials: "same-origin",
          signal: controller.signal,
        });
        if (!response.ok) {
          const info = await response.json().catch(() => null) as { error?: { message?: string } } | null;
          throw new Error(info?.error?.message ??
            (response.status === 413 ? "PDF terlalu besar untuk pratinjau."
              : "Gagal memuat PDF dari Nextcloud (HTTP " + response.status + ")."));
        }
        if (!(response.headers.get("content-type") ?? "").toLowerCase().includes("application/pdf")) {
          throw new Error("Respons pratinjau bukan dokumen PDF.");
        }
        const pdf = await response.blob();
        if (controller.signal.aborted) return;
        blobUrl = URL.createObjectURL(pdf);
        setPreview({ status: "ready", url: blobUrl });
      } catch (caught) {
        if (!controller.signal.aborted) {
          setPreview({ status: "error", url: null,
            message: caught instanceof Error ? caught.message : "Pratinjau dokumen tidak tersedia." });
        }
      }
    }
    void fetchPreview();
    return () => {
      controller.abort();
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [folderKey, fileName, documentId, attempt]);

  return (
    <div className="document-pdf-preview" aria-label="Pratinjau PDF">
      {preview.status === "loading" ? (
        <div className="document-pdf-loading" role="status" aria-live="polite">
          <Icon name="refresh-cw" />
          <strong>Memuat pratinjau PDF dari Nextcloud...</strong>
          <p>Metadata dan informasi stakeholder tetap dapat dibaca selama PDF dimuat.</p>
        </div>
      ) : preview.status === "error" ? (
        <div className="document-pdf-loading" role="alert">
          <Icon name="file" />
          <strong>Pratinjau belum tersedia</strong>
          <p>{preview.message}</p>
          <button type="button" className="action-button secondary"
            onClick={() => setAttempt(value => value + 1)}>
            <Icon name="refresh-cw" />Coba Lagi
          </button>
        </div>
      ) : (
        <>
          {!rendered ? (
            <div className="document-pdf-rendering" role="status">
              <Icon name="refresh-cw" />Menampilkan halaman PDF...
            </div>
          ) : null}
          <iframe title={"Pratinjau " + fileName} src={preview.url}
            onLoad={() => setRendered(true)}
            referrerPolicy="no-referrer"
            className={!rendered ? "document-pdf-frame-loading" : ""} />
        </>
      )}
    </div>
  );
}
