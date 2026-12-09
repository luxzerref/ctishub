"use client";

import { useEffect, useState, type FormEvent } from "react";
import { CtisButton, CtisNavLink } from "@/components/ui/ctis-actions";
import { CtisNotice } from "@/components/ui/ctis-notice";
import { documentGroups } from "@/modules/documents/catalog";
import { documentDetailHref } from "@/modules/documents/detail-links";
import type { AttachDocumentResult, DocumentCandidate } from "@/modules/documents/stakeholder-document-picker-types";

function candidateKey(row: DocumentCandidate) { return row.document_id ? "doc:" + row.document_id : "file:" + row.file_name; }
function selectable(row: DocumentCandidate) { return !row.already_linked && !row.blocked_reason; }
export function StakeholderDocumentPicker({ stakeholderId, canLinkNda, canLinkOther, onLinked }: {
  stakeholderId: string; canLinkNda: boolean; canLinkOther: boolean; onLinked: () => void;
}) {
  const choices = documentGroups.find(group => group.key === "stakeholder")?.folders
    .filter(folder => folder.key === "nda-pks" ? canLinkNda : canLinkOther) ?? [];
  const [open, setOpen] = useState(false);
  const [folder, setFolder] = useState(choices[0]?.key ?? "");
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<DocumentCandidate[]>([]);
  const [loadedFolder, setLoadedFolder] = useState("");
  const [picked, setPicked] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const endpoint = "/api/v1/stakeholders/" + encodeURIComponent(stakeholderId) + "/documents/attach";

  useEffect(() => {
    if (!open || !folder) return;
    const controller = new AbortController();
    setLoading(true); setLoadedFolder(""); setRows([]); setPicked(""); setConfirmed(false); setError("");
    async function load() {
      try {
        const response = await fetch(endpoint + "?folder=" + encodeURIComponent(folder), {
          signal: controller.signal, credentials: "same-origin", cache: "no-store",
        });
        const result = await response.json() as { data?: DocumentCandidate[]; error?: { message: string } };
        if (!response.ok || !result.data) throw new Error(result.error?.message ?? "Daftar dokumen tidak dapat dimuat.");
        if (!controller.signal.aborted) { setRows(result.data); setLoadedFolder(folder); }
      } catch (cause) {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Daftar dokumen tidak dapat dimuat.");
      } finally { if (!controller.signal.aborted) setLoading(false); }
    }
    void load();
    return () => controller.abort();
  }, [open, folder, attempt, endpoint]);

  const visible = loadedFolder === folder ? rows.filter(row =>
    [row.title, row.file_name, row.reference_number ?? ""].join(" ").toLocaleLowerCase("id").includes(search.trim().toLocaleLowerCase("id"))) : [];
  const selected = visible.find(row => candidateKey(row) === picked);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !selectable(selected) || !confirmed || saving || loading || selected.folder_key !== folder) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch(endpoint, {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          document_id: selected.document_id, expected_revision: selected.expected_revision,
          folder_key: selected.folder_key, file_name: selected.file_name, file_id: selected.file_id, etag: selected.etag,
          confirmed: true,
        }),
      });
      const result = await response.json() as { data?: AttachDocumentResult; error?: { message: string } };
      if (!response.ok || !result.data) throw new Error(result.error?.message ?? "Pengaitan dokumen gagal.");
      setNotice(result.data.already_linked ? "Dokumen ini sudah terkait. Tidak ada relasi tambahan."
        : "Dokumen berhasil dikaitkan. Tidak ada upload ulang atau salinan file.");
      setOpen(false); setRows([]); setLoadedFolder(""); setPicked(""); setConfirmed(false); setSearch("");
      onLinked();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Pengaitan dokumen gagal.");
      setConfirmed(false);
    } finally { setSaving(false); }
  }

  if (!choices.length) return null;
  return <div className="documents-upload-area">
    <div className="documents-upload-trigger">
      <CtisButton intent="view" icon="file" disabled={saving} aria-expanded={open}
        onClick={() => {
          setOpen(value => !value); setError(""); setNotice(""); setLoadedFolder(""); setPicked(""); setConfirmed(false); setSearch("");
        }}>{open ? "Tutup Pusat Dokumen" : "Pilih dari Pusat Dokumen"}</CtisButton>
    </div>
    {open ? <form className="documents-upload-form" onSubmit={event => void submit(event)}>
      <strong>Kaitkan dokumen yang sudah tersedia</strong>
      <p>Pilih kategori, cari dokumen, lalu kaitkan ke stakeholder ini. File tidak diunggah ulang. Metadata dan hubungan stakeholder lain tetap utuh.</p>
      <label className="field">Jenis dokumen
        <select value={folder} disabled={saving} onChange={event => {
          setFolder(event.target.value); setSearch(""); setPicked(""); setConfirmed(false); setLoadedFolder("");
        }}>{choices.map(choice => <option key={choice.key} value={choice.key}>{choice.label}</option>)}</select>
      </label>
      <label className="field">Cari judul, nama file, atau nomor referensi
        <input type="search" value={search} disabled={saving || loading} onChange={event => {
          setSearch(event.target.value); setPicked(""); setConfirmed(false);
        }} placeholder="Cari dokumen..." />
      </label>
      <label className="field">Pilih dokumen
        <select value={picked} disabled={loading || saving || loadedFolder !== folder} onChange={event => {
          setPicked(event.target.value); setConfirmed(false);
        }}>
          <option value="">{loading ? "Memuat daftar..." : "Pilih dokumen (" + visible.length + ")"}</option>
          {visible.map(row => <option key={candidateKey(row)} value={candidateKey(row)} disabled={!selectable(row)}>
            {row.title}{row.title !== row.file_name ? " — " + row.file_name : ""}
            {row.already_linked ? " · Sudah terkait" : row.blocked_reason ? " · Perlu diperiksa" : !row.document_id ? " · Belum diregistrasi" : ""}
          </option>)}
        </select>
      </label>
      <CtisButton intent="neutral" icon="refresh-cw" disabled={saving || loading} onClick={() => {
        setPicked(""); setConfirmed(false); setLoadedFolder(""); setAttempt(value => value + 1);
      }}>Muat ulang daftar</CtisButton>
      {loadedFolder === folder && !visible.length ? <CtisNotice tone="info">Tidak ada dokumen yang cocok. Jika file baru diunggah tetapi belum muncul, sinkronkan kategori melalui Pusat Dokumen.</CtisNotice> : null}
      {loadedFolder === folder && visible.some(row => row.blocked_reason && !row.already_linked) ?
        <CtisNotice tone="warning">{visible.filter(row => row.blocked_reason && !row.already_linked).length} dokumen perlu diperiksa di Pusat Dokumen sebelum dapat dikaitkan. {visible.find(row => row.blocked_reason && !row.already_linked)?.blocked_reason}</CtisNotice> : null}
      {selected ? <>
        <dl className="stakeholder-record-facts">
          <div><dt>Nama file</dt><dd>{selected.file_name}</dd></div>
          <div><dt>Nomor referensi</dt><dd>{selected.reference_number ?? "—"}</dd></div>
          <div><dt>Tanggal</dt><dd>{selected.document_date ?? "—"}</dd></div>
          <div><dt>Stakeholder terkait</dt><dd>{selected.linked_count}</dd></div>
        </dl>
        <CtisNavLink intent="view" icon="eye" href={documentDetailHref(selected.folder_key, selected.file_name, selected.document_id ?? undefined)}
          target="_blank" rel="noreferrer">Lihat dokumen (tab baru)</CtisNavLink>
        {!selected.document_id ? <CtisNotice tone="info">File belum diregistrasi. Sistem akan membuat satu registrasi dan relasi; metadata lainnya dapat dilengkapi di Pusat Dokumen.</CtisNotice> : null}
        <label className="documents-relink-verify"><input type="checkbox" checked={confirmed} disabled={saving}
          onChange={event => setConfirmed(event.target.checked)} />Saya telah memeriksa bahwa dokumen ini memang berkaitan dengan stakeholder ini.</label>
      </> : null}
      <p className="documents-upload-warning">Pengaitan dokumen NDA tidak menetapkan persetujuan NDA formal.</p>
      <CtisButton type="submit" intent="save" icon="check-circle" busy={saving}
        disabled={!selected || !selectable(selected) || !confirmed || loading}>Kaitkan Dokumen</CtisButton>
    </form> : null}
    {error ? <CtisNotice tone="error">{error}</CtisNotice> : null}
    {notice ? <CtisNotice tone="success">{notice}</CtisNotice> : null}
  </div>;
}
