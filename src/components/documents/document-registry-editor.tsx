"use client";

import { useState, type FormEvent } from "react";

import { Icon } from "@/components/ui/icon";
import { CtisButton } from "@/components/ui/ctis-actions";
import { CtisNotice } from "@/components/ui/ctis-notice";
import type {
  DocumentActivityLink, DocumentManagedFile, DocumentStakeholderLink,
} from "@/modules/documents/registry-types";

type LookupStakeholders = { data: DocumentStakeholderLink[]; error?: { message: string } };
type LookupActivities = { data: DocumentActivityLink[]; error?: { message: string } };

export function DocumentRegistryEditor({
  folderKey, file, onSaved, onClose,
}: {
  folderKey: string;
  file: DocumentManagedFile;
  onSaved: () => void;
  onClose: () => void;
}) {
  const record = file.registry;
  const [title, setTitle] = useState(record?.title ?? file.name);
  const [referenceNumber, setReferenceNumber] = useState(record?.reference_number ?? "");
  const [documentDate, setDocumentDate] = useState(record?.document_date ?? "");
  const [classification, setClassification] = useState(record?.classification ?? "");
  const [notes, setNotes] = useState(record?.notes ?? "");
  const [stakeholderLinks, setStakeholderLinks] = useState<DocumentStakeholderLink[]>(record?.stakeholders ?? []);
  const [activityLinks, setActivityLinks] = useState<DocumentActivityLink[]>(record?.activities ?? []);
  const [stakeholderSearch, setStakeholderSearch] = useState("");
  const [activitySearch, setActivitySearch] = useState("");
  const [stakeholderOptions, setStakeholderOptions] = useState<DocumentStakeholderLink[]>([]);
  const [activityOptions, setActivityOptions] = useState<DocumentActivityLink[]>([]);
  const [saving, setSaving] = useState(false);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");

  async function searchLinks(kind: "stakeholder" | "activity") {
    const search = (kind === "stakeholder" ? stakeholderSearch : activitySearch).trim();
    if (search.length < 2) {
      setError("Masukkan minimal dua karakter untuk mencari.");
      return;
    }
    setSearching(true);
    setError("");
    try {
      const url = kind === "stakeholder"
        ? "/api/v1/stakeholders/lookup?search=" + encodeURIComponent(search)
        : "/api/v1/activities?search=" + encodeURIComponent(search) + "&page_size=15";
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) throw new Error("Gagal mencari referensi. Periksa hak akses.");
      if (kind === "stakeholder") {
        const result = await response.json() as LookupStakeholders;
        setStakeholderOptions(result.data ?? []);
      } else {
        const result = await response.json() as LookupActivities;
        setActivityOptions(result.data ?? []);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Pencarian gagal.");
    } finally {
      setSearching(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/v1/documents/registry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify({
          folder_key: folderKey,
          file_name: file.name,
          title,
          reference_number: referenceNumber || null,
          document_date: documentDate || null,
          classification: classification || null,
          notes: notes || null,
          stakeholder_ids: stakeholderLinks.map(link => link.id),
          activity_ids: activityLinks.map(link => link.id),
          expected_revision: record?.revision ?? null,
          ...(record ? { document_id: record.id } : {}),
        }),
      });
      const result = await response.json() as { error?: { message: string } };
      if (!response.ok) throw new Error(result.error?.message ?? "Metadata tidak dapat disimpan.");
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Metadata tidak dapat disimpan.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="documents-registry-panel" aria-label="Registrasi dan pengaitan dokumen">
      <div className="documents-registry-heading">
        <div>
          <strong>{record ? "Edit metadata dan relasi" : "Registrasi file Nextcloud"}</strong>
          <p>{file.name} · {record ? "Revisi metadata " + record.revision : "Belum diregistrasi"}</p>
        </div>
        <CtisButton intent="neutral" icon="arrow-left" onClick={onClose} disabled={saving}>
          Tutup
        </CtisButton>
      </div>
      <form className="documents-registry-form ctis-document-form" onSubmit={event => void submit(event)}>
        {folderKey === "nda-pks" ? <CtisNotice tone="info">Simpan metadata arsip dan hubungan terlebih dahulu. Form Metadata Perjanjian NDA/PKS tersedia pada halaman Edit Metadata ini setelah stakeholder terkait tersimpan. Nomor perjanjian dan masa berlaku diisi pada form tersebut.</CtisNotice> : null}
        <div className="documents-registry-fields">
          <label className="field">Judul Dokumen
            <input value={title} onChange={event => setTitle(event.target.value)}
              maxLength={200} required />
          </label>
          <label className="field">{folderKey === "nda-pks" ? "Referensi arsip (opsional, bukan nomor NDA)" : "Nomor/Referensi Dokumen (opsional)"}
            <input value={referenceNumber} onChange={event => setReferenceNumber(event.target.value)}
              maxLength={160} />
          </label>
          <label className="field">{folderKey === "nda-pks" ? "Tanggal arsip dokumen" : "Tanggal Dokumen"}
            <input type="date" value={documentDate} onChange={event => setDocumentDate(event.target.value)} />
          </label>
          <label className="field">Klasifikasi Dokumen (opsional)
            <input value={classification} onChange={event => setClassification(event.target.value)}
              maxLength={80} placeholder="Ikuti kebijakan klasifikasi instansi" />
          </label>
          <label className="field documents-registry-wide">Catatan
            <textarea value={notes} onChange={event => setNotes(event.target.value)}
              maxLength={1500} rows={2} />
          </label>
        </div>

        <div className="documents-link-grid">
          <div className="documents-link-section">
            <strong>Hubungkan ke Stakeholder</strong>
            <p>Tambahkan satu atau beberapa stakeholder. Tidak mengubah profil atau PIC.</p>
            <div className="documents-link-search">
              <input aria-label="Cari stakeholder" value={stakeholderSearch}
                onChange={event => setStakeholderSearch(event.target.value)}
                placeholder="Nama atau kode stakeholder" maxLength={100} />
              <CtisButton intent="view" icon="search" disabled={searching}
                onClick={() => void searchLinks("stakeholder")}>Cari</CtisButton>
            </div>
            {stakeholderOptions.length ? <div className="documents-link-options">
              {stakeholderOptions.map(item => <button type="button" key={item.id}
                disabled={stakeholderLinks.some(link => link.id === item.id)}
                onClick={() => setStakeholderLinks(current => [...current, item])}>
                <Icon name="plus" />{item.code} · {item.name}
              </button>)}
            </div> : null}
            <div className="documents-link-chips" aria-label="Stakeholder terpilih">
              {stakeholderLinks.map(item => <span key={item.id}>
                {item.code} · {item.name}
                <button type="button" aria-label={"Lepas " + item.name}
                  onClick={() => setStakeholderLinks(current => current.filter(link => link.id !== item.id))}>×</button>
              </span>)}
              {!stakeholderLinks.length ? <small>Belum ada stakeholder terpilih.</small> : null}
            </div>
          </div>

          <div className="documents-link-section">
            <strong>Hubungkan ke Kegiatan</strong>
            <p>Satu file dapat direferensikan oleh beberapa kegiatan.</p>
            <div className="documents-link-search">
              <input aria-label="Cari kegiatan" value={activitySearch}
                onChange={event => setActivitySearch(event.target.value)}
                placeholder="Cari judul kegiatan" maxLength={100} />
              <CtisButton intent="view" icon="search" disabled={searching}
                onClick={() => void searchLinks("activity")}>Cari</CtisButton>
            </div>
            {activityOptions.length ? <div className="documents-link-options">
              {activityOptions.map(item => <button type="button" key={item.id}
                disabled={activityLinks.some(link => link.id === item.id)}
                onClick={() => setActivityLinks(current => [...current, item])}>
                <Icon name="plus" />{item.title}
              </button>)}
            </div> : null}
            <div className="documents-link-chips" aria-label="Kegiatan terpilih">
              {activityLinks.map(item => <span key={item.id}>
                {item.title}
                <button type="button" aria-label={"Lepas " + item.title}
                  onClick={() => setActivityLinks(current => current.filter(link => link.id !== item.id))}>×</button>
              </span>)}
              {!activityLinks.length ? <small>Belum ada kegiatan terpilih.</small> : null}
            </div>
          </div>
        </div>
        {error ? <CtisNotice tone="error">{error}</CtisNotice> : null}
        <p className="documents-registry-footnote">
          Perubahan ini hanya menyimpan metadata dan hubungan di database CTIS.
          File asli tetap berada di Nextcloud; tidak ada pemindahan atau penghapusan.
        </p>
        <div className="documents-registry-actions">
          <CtisButton intent="neutral" icon="arrow-left" onClick={onClose} disabled={saving}>
            Batal
          </CtisButton>
          <CtisButton intent="save" icon="check-circle" busy={saving} type="submit">
            {saving ? "Menyimpan..." : "Simpan Metadata"}
          </CtisButton>
        </div>
      </form>
    </section>
  );
}
