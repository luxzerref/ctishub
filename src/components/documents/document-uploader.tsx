"use client";

import { useRef, useState, type FormEvent } from "react";

import { CtisButton } from "@/components/ui/ctis-actions";
import { MAX_DOCUMENT_UPLOAD_BYTES } from "@/modules/documents/upload-validation";

export type DocumentUploadScopes = {
  enabled: boolean;
  nda: boolean;
  stakeholder: boolean;
  internal: boolean;
};

type UploadJson = { error?: { message: string }; warning?: string };

function fileSize(bytes: number): string {
  return (bytes / (1024 * 1024)).toFixed(2) + " MB";
}

/** One new file into a fixed category; no inline preview or arbitrary destination. */
export function DocumentUploader({
  folderKey, folderLabel, enabled, onUploaded,
}: {
  folderKey: string;
  folderLabel: string;
  enabled: boolean;
  onUploaded: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  if (!enabled) return null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (uploading || !selectedFile) return;
    setError("");
    setSuccess("");
    if (selectedFile.size === 0 || selectedFile.size > MAX_DOCUMENT_UPLOAD_BYTES) {
      setError("Ukuran file harus antara 1 B dan 20 MB.");
      return;
    }
    setUploading(true);
    try {
      const response = await fetch(
        "/api/v1/documents/nextcloud/upload?folder=" + encodeURIComponent(folderKey),
        {
          method: "POST",
          headers: {
            "Content-Type": selectedFile.type || "application/octet-stream",
            "X-CTIS-Filename": encodeURIComponent(selectedFile.name),
          },
          body: selectedFile,
          cache: "no-store",
          credentials: "same-origin",
        },
      );
      const data = await response.json() as UploadJson;
      if (!response.ok) throw new Error(data.error?.message ?? "Upload gagal.");
      setSuccess(data.warning ?? "File tersimpan di Nextcloud. Pengaitan ke stakeholder/kegiatan belum tersedia.");
      setSelectedFile(null);
      if (fileInput.current) fileInput.current.value = "";
      setOpen(false);
      onUploaded();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Upload gagal.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="documents-upload-area">
      <div className="documents-upload-trigger">
        <CtisButton intent={open ? "neutral" : "import"} icon={open ? "arrow-left" : "upload"}
          disabled={uploading} onClick={() => {
            setOpen(current => !current);
            setError("");
            setSuccess("");
          }}>
          {open ? "Tutup Upload" : "Unggah Dokumen"}
        </CtisButton>
      </div>
      {open ? <form className="documents-upload-form ctis-document-form" onSubmit={event => void submit(event)}>
        <strong>Tujuan: {folderLabel}</strong>
        <p>File disimpan satu kali di folder Nextcloud yang sedang dipilih, tanpa menimpa nama yang sama.</p>
        <label className="field">
          Pilih file (PDF, DOCX, XLSX, PPTX, maksimum 20 MB)
          <input ref={fileInput} type="file" accept=".pdf,.docx,.xlsx,.pptx" required disabled={uploading}
            onChange={event => { setSelectedFile(event.target.files?.[0] ?? null); setError(""); }} />
        </label>
        {selectedFile ? <span className="documents-upload-selection">
          {selectedFile.name} · {fileSize(selectedFile.size)}
        </span> : null}
        <p className="documents-upload-warning">
          CTIS QA masih HTTP. Gunakan file dummy/nonrahasia sampai HTTPS tersedia.
        </p>
        {error ? <p className="documents-error" role="alert">{error}</p> : null}
        <div className="documents-upload-actions">
          <CtisButton intent="save" icon="upload" type="submit" busy={uploading} disabled={!selectedFile}>
            {uploading ? "Mengunggah..." : "Simpan ke Nextcloud"}
          </CtisButton>
        </div>
      </form> : null}
      {!open && success ? <p className="documents-success" role="status">{success}</p> : null}
    </div>
  );
}
