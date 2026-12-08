"use client";

import { useState } from "react";
import { CtisButton } from "@/components/ui/ctis-actions";
import { CtisNotice } from "@/components/ui/ctis-notice";
import type { DocumentManagedFile } from "@/modules/documents/registry-types";
import type { ReplacementReview } from "@/modules/documents/document-replacement";

export function DocumentReplacementPanel({ folderKey, file, onSaved, onClose }: {
  folderKey: string; file: DocumentManagedFile; onSaved: () => void; onClose: () => void;
}) {
  const [review, setReview] = useState<ReplacementReview | null>(null);
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function send(mode: "review" | "confirm") {
    if (busy || !file.registry || (mode === "confirm" && (!review || !confirmed || reason.trim().length < 5))) return;
    setBusy(true); setError("");
    if (mode === "review") { setReview(null); setConfirmed(false); }
    try {
      const response = await fetch("/api/v1/documents/registry/replacement", {
        method: "POST", cache: "no-store", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode, document_id: file.registry.id, expected_revision: file.registry.revision,
          folder_key: folderKey, file_name: file.name,
          ...(mode === "confirm" && review ? { confirmed, reason,
            candidate_file_id: review.candidate.file_id, candidate_etag: review.candidate.etag } : {}),
        }),
      });
      const json = await response.json() as { data?: ReplacementReview; error?: { message: string } };
      if (!response.ok || !json.data) throw new Error(json.error?.message ?? "Tinjauan gagal.");
      if (mode === "review") setReview(json.data);
      else onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Tinjauan gagal.");
      setReview(null); setConfirmed(false);
    } finally { setBusy(false); }
  }
  return <section className="documents-relink-panel" aria-label="Tinjau versi atau pengganti dokumen">
    <div className="documents-relink-head">
      <div><strong>Tinjau Versi / Pengganti</strong><p>Periksa identitas file pada lokasi saat ini. Tidak mengubah file di Nextcloud.</p></div>
      <CtisButton intent="neutral" disabled={busy} onClick={onClose}>Tutup</CtisButton>
    </div>
    <CtisNotice tone="warning">Buka file kandidat langsung di Nextcloud dan pastikan isinya benar. Hanya setujui sebagai versi baru jika masih merupakan dokumen yang sama. Persetujuan ini tidak mengubah informasi atau status NDA dan tidak menyimpan salinan file lama.</CtisNotice>
    <div className="documents-relink-actions">
      <CtisButton intent="view" icon="refresh-cw" busy={busy && !review} disabled={busy} onClick={() => void send("review")}>Periksa File Terbaru</CtisButton>
    </div>
    {review ? <>
      <div className="documents-relink-compare">
        <div><small>Identitas lama</small><strong>{review.title}</strong><span>File ID: {review.previous.file_id}</span><small>ETag: {review.previous.etag}</small><small>Versi: {review.previous.version ?? "—"}</small></div>
        <div><small>{review.kind === "new_file_id" ? "File ID berbeda" : "ETag berubah"}</small><strong>{review.file_name}</strong><span>File ID: {review.candidate.file_id}</span><small>ETag: {review.candidate.etag}</small><small>Ukuran: {review.candidate.size ?? "—"} byte</small></div>
      </div>
      <label className="field">Alasan persetujuan
        <input value={reason} maxLength={500} disabled={busy} onChange={event => setReason(event.target.value)} placeholder="Misalnya: dokumen final telah diperiksa" />
      </label>
      <label className="documents-relink-verify"><input type="checkbox" checked={confirmed} disabled={busy}
        onChange={event => setConfirmed(event.target.checked)} />
        Saya sudah memeriksa isi file di Nextcloud dan memastikan metadata serta semua relasi dokumen ini masih berlaku.</label>
      <div className="documents-relink-actions">
        <CtisButton intent="save" icon="check-circle" busy={busy} disabled={busy || !confirmed || reason.trim().length < 5}
          onClick={() => void send("confirm")}>Setujui sebagai versi baru</CtisButton>
      </div>
      <p>Jika file merupakan dokumen lain, jangan setujui. Beri nama yang berbeda di Nextcloud, lalu registrasikan secara terpisah.</p>
    </> : null}
    {error ? <CtisNotice tone="error">{error}</CtisNotice> : null}
  </section>;
}
