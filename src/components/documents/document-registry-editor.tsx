"use client";

import { useState, type FormEvent } from "react";

import { Icon } from "@/components/ui/icon";
import { CtisButton } from "@/components/ui/ctis-actions";
import { CtisNotice } from "@/components/ui/ctis-notice";
import { DocumentNdaEditor } from "@/components/documents/document-nda-editor";
import type {
  DocumentActivityLink, DocumentManagedFile, DocumentStakeholderLink,
} from "@/modules/documents/registry-types";

type LookupStakeholders = { data: DocumentStakeholderLink[]; error?: { message: string } };
type LookupActivities = { data: DocumentActivityLink[]; error?: { message: string } };

export function DocumentRegistryEditor({
  folderKey, file, onSaved, onClose, canWriteRegistry = true, canCreateNda = false, canUpdateNda = false,
}: {
  folderKey: string;
  file: DocumentManagedFile;
  onSaved: () => void;
  onClose: () => void;
  canWriteRegistry?: boolean;
  canCreateNda?: boolean;
  canUpdateNda?: boolean;
}) {
  const record = file.registry;
  const isNda = folderKey === "nda-pks";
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
      const registry = {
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
      };
      let body: unknown = registry;
      if (isNda) {
        const fields = new FormData(event.currentTarget);
        const mode = fields.get("nda_mode");
        if (mode !== "archive" && mode !== "agreement") throw new Error("Pilih dan lengkapi catatan perjanjian NDA terlebih dahulu, atau pilih simpan arsip saja.");
        if (mode === "archive" && !canWriteRegistry) throw new Error("Pilih metadata perjanjian yang akan disimpan.");
        let agreement = null;
        if (mode === "agreement") {
          const ndaId = fields.get("nda_record_id") || null;
          const metadata: Record<string, string | null> = {};
          for (const key of ["nda_number", "bssn_number", "stakeholder_number", "bssn_signer_name", "bssn_signer_title",
            "stakeholder_signer_name", "stakeholder_signer_title", "agreement_stage", "signed_at", "effective_at",
            "validity_type", "expires_at", "owner_name", "document_reference", "classification", "notes"]) {
            const value = fields.get(key);
            if (typeof value === "string") metadata[key] = value.trim() || null;
          }
          if (canWriteRegistry) {
            // An identical legacy value is one shared field for this selected
            // agreement; distinct values remain separately editable and untouched.
            if (fields.has("nda_shared_reference")) metadata.document_reference = registry.reference_number;
            if (fields.has("nda_shared_classification")) metadata.classification = registry.classification;
            if (fields.has("nda_shared_notes")) metadata.notes = registry.notes;
          }
          agreement = { stakeholder_id: fields.get("nda_stakeholder_id"), nda_id: ndaId,
            expected_updated_at: fields.get("nda_expected_updated_at") || null, metadata };
        }
        const sameIds = (left: string[], right: string[]) => left.length === right.length && left.every(id => right.includes(id));
        const archiveChanged = !record || registry.title !== record.title || registry.reference_number !== record.reference_number ||
          registry.document_date !== record.document_date || registry.classification !== record.classification || registry.notes !== record.notes ||
          !sameIds(registry.stakeholder_ids, record.stakeholders.map(link => link.id)) ||
          !sameIds(registry.activity_ids, record.activities.map(link => link.id));
        // Avoid a slow folder scan and unnecessary document revision when only
        // agreement metadata changed on an already registered document.
        body = { registry, write_registry: canWriteRegistry && (archiveChanged || agreement === null), agreement };
      }
      const response = await fetch(isNda ? "/api/v1/documents/registry/nda" : "/api/v1/documents/registry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify(body),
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
          <strong>{isNda ? "Metadata Dokumen NDA/PKS" : record ? "Edit metadata dan relasi" : "Registrasi file Nextcloud"}</strong>
          <p>{file.name} · {record ? "Revisi metadata " + record.revision : "Belum diregistrasi"}</p>
        </div>
        <CtisButton intent="neutral" icon="arrow-left" onClick={onClose} disabled={saving}>
          Tutup
        </CtisButton>
      </div>
      <form className="documents-registry-form ctis-document-form" onSubmit={event => void submit(event)}>
        {isNda ? <CtisNotice tone="info">Satu formulir dan satu penyimpanan. Pilih stakeholder, lengkapi informasi perjanjian jika tersedia, lalu simpan. Tidak mengubah pilihan NDA utama.</CtisNotice> : null}
        {!canWriteRegistry ? <CtisNotice tone="info">Informasi arsip dan relasi hanya dapat dibaca dengan izin Anda. Metadata perjanjian yang diizinkan tetap dapat diedit.</CtisNotice> : null}
        <fieldset className="nda-unified-fieldset" disabled={!canWriteRegistry || saving}>
        {isNda ? <div className="nda-form-group-title">Identitas dokumen</div> : null}
        <div className="documents-registry-fields">
          <label className="field">Judul Dokumen
            <input value={title} onChange={event => setTitle(event.target.value)}
              maxLength={200} required />
          </label>
          {!isNda ? <>
          <label className="field">{folderKey === "nda-pks" ? "Referensi arsip (opsional, bukan nomor NDA)" : "Nomor/Referensi Dokumen (opsional)"}
            <input value={referenceNumber} onChange={event => setReferenceNumber(event.target.value)}
              maxLength={160} />
          </label>
          <label className="field">{folderKey === "nda-pks" ? "Tanggal arsip dokumen" : "Tanggal Dokumen"}
            <input type="date" value={documentDate} onChange={event => setDocumentDate(event.target.value)} />
          </label>
          </> : null}
          <label className="field">Klasifikasi Dokumen (opsional)
            <input value={classification} onChange={event => setClassification(event.target.value)}
              maxLength={80} placeholder="Ikuti kebijakan klasifikasi instansi" />
          </label>
          <label className="field documents-registry-wide">Catatan
            <textarea value={notes} onChange={event => setNotes(event.target.value)}
              maxLength={1500} rows={2} />
          </label>
        </div>

        {isNda ? <details className="nda-legacy-fields">
          <summary>Informasi arsip tambahan (opsional)</summary>
          <p>Referensi dan tanggal arsip berbeda dari nomor NDA dan tanggal tanda tangan.</p>
          <div className="documents-registry-fields">
          <label className="field">{folderKey === "nda-pks" ? "Referensi arsip (opsional, bukan nomor NDA)" : "Nomor/Referensi Dokumen (opsional)"}
            <input value={referenceNumber} onChange={event => setReferenceNumber(event.target.value)}
              maxLength={160} />
          </label>
          <label className="field">{folderKey === "nda-pks" ? "Tanggal arsip dokumen" : "Tanggal Dokumen"}
            <input type="date" value={documentDate} onChange={event => setDocumentDate(event.target.value)} />
          </label>
          </div>
        </details> : null}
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
                  onClick={() => {
                    if (isNda && !window.confirm("Lepas stakeholder ini? Isian NDA yang belum disimpan untuk pihak ini dapat hilang. Relasi perjanjian formal tetap dilindungi.")) return;
                    setStakeholderLinks(current => current.filter(link => link.id !== item.id));
                  }}>×</button>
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
        </fieldset>
        {isNda ? <fieldset className="nda-unified-fieldset" disabled={saving}>
          <DocumentNdaEditor record={record} stakeholders={stakeholderLinks} canCreate={canCreateNda}
            canUpdate={canUpdateNda} canWriteRegistry={canWriteRegistry} />
        </fieldset> : null}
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
