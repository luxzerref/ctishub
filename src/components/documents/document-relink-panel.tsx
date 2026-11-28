"use client";

import { useEffect, useState } from "react";

import { Icon } from "@/components/ui/icon";
import { CtisButton } from "@/components/ui/ctis-actions";
import type { DocumentManagedFile } from "@/modules/documents/registry-types";
import type { RelinkCandidate, RelinkSearchResult } from "@/modules/documents/relink";

type ResponseData = {
  data?: RelinkSearchResult;
  error?: { code: string; message: string };
};

function fileSize(bytes: number | null): string {
  if (bytes === null) return "Ukuran belum tersedia";
  return bytes < 1024 * 1024 ? (bytes / 1024).toFixed(1) + " KB"
    : (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

export function DocumentRelinkPanel({
  file, onSaved, onClose,
}: {
  file: DocumentManagedFile;
  onSaved: () => void;
  onClose: () => void;
}) {
  const documentId = file.registry?.id ?? "";
  const [result, setResult] = useState<RelinkSearchResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  const [verified, setVerified] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function lookup() {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(
          "/api/v1/documents/registry/relink?document_id=" + encodeURIComponent(documentId),
          { signal: controller.signal, cache: "no-store", credentials: "same-origin" },
        );
        const json = await response.json() as ResponseData;
        if (!response.ok || !json.data) {
          throw new Error(json.error?.message ?? "Pencarian identitas file gagal.");
        }
        if (!controller.signal.aborted) setResult(json.data);
      } catch (cause) {
        if (!controller.signal.aborted) {
          setError(cause instanceof Error ? cause.message : "Pencarian identitas file gagal.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    if (documentId) void lookup();
    return () => controller.abort();
  }, [documentId]);

  async function save(candidate: RelinkCandidate) {
    if (!verified || saving || !result) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/v1/documents/registry/relink", {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          document_id: result.document.id,
          expected_revision: result.document.revision,
          candidate_folder_key: candidate.folder_key,
          candidate_file_name: candidate.file_name,
          candidate_file_id: candidate.file_id,
          candidate_etag: candidate.etag,
        }),
      });
      const json = await response.json() as ResponseData;
      if (!response.ok) throw new Error(json.error?.message ?? "Gagal memperbaiki tautan.");
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Gagal memperbaiki tautan.");
    } finally { setSaving(false); }
  }

  return (
    <section className="documents-relink-panel" aria-label="Perbaiki tautan file Nextcloud">
      <div className="documents-relink-head">
        <div>
          <strong><Icon name="refresh-cw" />Perbaiki Tautan File</strong>
          <p>Mencocokkan ID file Nextcloud, bukan kemiripan nama. File dan relasi tidak dipindah atau dihapus.</p>
        </div>
        <CtisButton intent="neutral" disabled={saving} onClick={onClose}>Tutup</CtisButton>
      </div>
      <div className="documents-relink-compare">
        <div>
          <small>Catatan lama di JUSTCTIS</small>
          <strong>{file.name}</strong>
          <span>Metadata revisi {file.registry?.revision ?? "—"}</span>
        </div>
        <Icon name="arrow-right" />
        <div>
          <small>Kandidat lokasi Nextcloud</small>
          {loading ? <strong>Sedang memeriksa File ID...</strong> :
            result?.candidates.length
              ? <strong>{result.candidates.length} kecocokan identitas</strong>
              : <strong>Belum ditemukan kecocokan</strong>}
          <span>{result ? result.folders_scanned + " folder diperiksa" :
            "Memeriksa kategori yang diizinkan"}</span>
        </div>
      </div>

      {result?.candidates.map((candidate, index) => (
        <label className="documents-relink-candidate" key={candidate.folder_key + ":" + candidate.file_name}>
          <input type="radio" name={"relink-" + documentId} checked={selected === index}
            disabled={saving} onChange={() => { setSelected(index); setVerified(false); }} />
          <span>
            <strong>{candidate.file_name}</strong>
            <small>{candidate.folder_label} · {fileSize(candidate.size)}</small>
            <small>File ID terverifikasi cocok dengan catatan lama.</small>
          </span>
        </label>
      ))}

      {result && !result.candidates.length ? (
        <p className="documents-relink-warning">
          Tidak ada file dengan File ID yang sama di folder CTIS yang bisa diakses.
          Jangan hubungkan file lain hanya berdasarkan nama. Periksa Nextcloud secara manual.
        </p>
      ) : null}
      {selected !== null && result?.candidates[selected] ? (
        <label className="documents-relink-verify">
          <input type="checkbox" checked={verified} disabled={saving}
            onChange={event => setVerified(event.target.checked)} />
          Saya sudah memeriksa nama dan lokasi file kandidat. Perbarui referensi metadata ke file ini.
        </label>
      ) : null}
      {error ? <p className="documents-error" role="alert">{error}</p> : null}
      <div className="documents-relink-actions">
        <small>Riwayat dokumen, versi, dan relasi stakeholder/kegiatan tetap utuh.</small>
        <CtisButton intent="save" icon="check-circle" busy={saving}
          disabled={!verified || selected === null || !result?.candidates[selected]}
          onClick={() => {
            const candidate = selected === null ? null : result?.candidates[selected];
            if (candidate) void save(candidate);
          }}>
          {saving ? "Memperbarui..." : "Tautkan Ulang"}
        </CtisButton>
      </div>
    </section>
  );
}
