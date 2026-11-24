"use client";

import { useRef, useState, type FormEvent } from "react";

import { Icon } from "@/components/ui/icon";
import { documentGroups } from "@/modules/documents/catalog";
import { MAX_DOCUMENT_UPLOAD_BYTES } from "@/modules/documents/upload-validation";

type UploadResult = {
  data?: { linked?: boolean; filename?: string };
  warning?: string;
  error?: { message?: string };
};

/**
 * Upload a file once to its existing Nextcloud category and explicitly
 * register the currently viewed stakeholder as its owner/link in PostgreSQL.
 * A linked document is NOT automatically a formal NDA approval record.
 */
export function StakeholderDocumentUpload({
  stakeholderId, canUploadNda, canUploadOther, onUploaded,
}: {
  stakeholderId: string;
  canUploadNda: boolean;
  canUploadOther: boolean;
  onUploaded: () => void;
}) {
  const choices = documentGroups.find(group => group.key === "stakeholder")?.folders
    .filter(folder => folder.key === "nda-pks" ? canUploadNda : canUploadOther) ?? [];
  const [open, setOpen] = useState(false);
  const [folderKey, setFolderKey] = useState(choices[0]?.key ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const picker = useRef<HTMLInputElement>(null);
  if (!choices.length) return null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !file) return;
    setError("");
    setNotice("");
    if (!choices.some(choice => choice.key === folderKey)) {
      setError("Kategori tujuan tidak tersedia."); return;
    }
    if (!file.size || file.size > MAX_DOCUMENT_UPLOAD_BYTES) {
      setError("Ukuran harus antara 1 B dan 20 MB."); return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/v1/documents/nextcloud/upload?folder=" +
        encodeURIComponent(folderKey), {
        method: "POST",
        cache: "no-store",
        credentials: "same-origin",
        headers: {
          "Content-Type": file.type || "application/octet-stream",
          "X-CTIS-Filename": encodeURIComponent(file.name),
          "X-CTIS-Stakeholder-ID": stakeholderId,
        },
        body: file,
      });
      const result = await response.json() as UploadResult;
      if (!response.ok) throw new Error(result.error?.message ?? "Upload tidak berhasil.");
      if (!result.data?.linked) {
        setError(result.warning ??
          "File tersimpan di Nextcloud, tetapi relasi belum terbentuk. Jangan unggah ulang.");
      } else {
        setNotice(result.warning ??
          "Dokumen tersimpan di Nextcloud dan otomatis dikaitkan ke stakeholder ini.");
      }
      setFile(null);
      if (picker.current) picker.current.value = "";
      setOpen(false);
      onUploaded();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Upload gagal.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="documents-upload-area">
      <div className="documents-upload-trigger">
        <button type="button" className="action-button" disabled={busy}
          onClick={() => { setOpen(value => !value); setError(""); setNotice(""); }}>
          <Icon name="upload" />{open ? "Tutup Upload" : "Unggah untuk Stakeholder"}
        </button>
      </div>
      {open ? (
        <form className="documents-upload-form" onSubmit={event => void submit(event)}>
          <strong>Unggah dan kaitkan langsung</strong>
          <p>File akan disimpan satu kali ke folder Nextcloud yang dipilih, lalu hubungan stakeholder dicatat otomatis di PostgreSQL.</p>
          <label className="field">
            Jenis dokumen
            <select value={folderKey} disabled={busy} required
              onChange={event => setFolderKey(event.target.value)}>
              {choices.map(choice => <option key={choice.key} value={choice.key}>{choice.label}</option>)}
            </select>
          </label>
          <label className="field">
            File (PDF, DOCX, XLSX, PPTX; maksimal 20 MB)
            <input ref={picker} type="file" accept=".pdf,.docx,.xlsx,.pptx" required
              disabled={busy} onChange={event => setFile(event.target.files?.[0] ?? null)} />
          </label>
          <p className="documents-upload-warning">
            QA masih menggunakan HTTP. Unggah hanya dokumen dummy/nonrahasia sampai HTTPS tersedia.
            Pengaitan file NDA tidak otomatis menetapkan persetujuan NDA formal.
          </p>
          <button type="submit" className="action-button" disabled={busy || !file}>
            <Icon name="upload" />{busy ? "Mengunggah dan mengaitkan..." : "Simpan & Kaitkan"}
          </button>
        </form>
      ) : null}
      {error ? <p className="documents-error" role="alert">{error}</p> : null}
      {notice ? <p className="documents-success" role="status">{notice}</p> : null}
    </div>
  );
}
