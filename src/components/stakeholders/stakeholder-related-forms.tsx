"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { stakeholderDateInput } from "@/modules/stakeholders/year";
import { StakeholderFlexibleDateField } from "@/components/stakeholders/stakeholder-flexible-date-field";
import { CtisButton } from "@/components/ui/ctis-actions";
import { Icon } from "@/components/ui/icon";
import { ndaValidityTypes, type NdaValidityType } from "@/modules/stakeholders/nda-reminders";
import type { StakeholderLinkedDocument } from "@/modules/documents/stakeholder-documents";

import type {
  StakeholderIpAssetDto,
  StakeholderNdaDto,
  StakeholderOverviewDto,
  StakeholderProgressDto,
} from "@/modules/stakeholders/read";

type StakeholderMilestone = StakeholderProgressDto["milestones"][number];

function shortDate(value: string | null | undefined): string {
  return value ? value.slice(0, 10) : "";
}

function MutationForm({
  title,
  children,
  endpoint,
  method,
  onSaved,
  unchangedFields,
  initiallyOpen,
}: {
  title: string;
  children: ReactNode;
  endpoint: string;
  method: "POST" | "PATCH";
  onSaved: () => void;
  unchangedFields?: Record<string, string>;
  initiallyOpen?: boolean;
}) {
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    const payload = Object.fromEntries(
      Object.entries(values)
        .filter(([key, value]) => unchangedFields?.[key] === undefined || unchangedFields[key] !== value)
        .map(([key, value]) => [key, typeof value === "string" && value.trim() === "" ? null : value]),
    );
    try {
      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null) as { error?: { code?: string } } | null;
        const ndaErrors: Record<string, string> = {
          INVALID_NDA_VALIDITY: "Pilih jenis masa berlaku yang sesuai dengan tanggal berakhir.",
          INVALID_DATE_ORDER: "Tanggal berakhir tidak boleh sebelum tanggal efektif.",
          DUPLICATE_NDA_NUMBER_OR_DOCUMENT: "Nomor perjanjian atau dokumen sudah digunakan oleh catatan NDA lain.",
          NDA_DOCUMENT_NOT_LINKED: "Kaitkan dokumen NDA/PKS ke stakeholder terlebih dahulu.",
          NDA_RELATION_CHANGED: "Relasi dokumen berubah. Muat ulang halaman sebelum menyimpan.",
        };
        if (result?.error?.code && ndaErrors[result.error.code]) {
          setError(ndaErrors[result.error.code]); return;
        }
        setError(response.status === 403
          ? "Akun Anda belum memiliki permission untuk mengubah bagian ini."
          : response.status === 409
            ? "Data duplikat tidak dapat disimpan."
            : "Data belum berhasil disimpan. Periksa isian dan coba lagi.");
        return;
      }
      onSaved();
    } catch {
      setError("Layanan tidak dapat dijangkau. Coba kembali.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <details className="stakeholder-related-form ctis-inline-form" open={initiallyOpen || undefined}>
      <summary><Icon name="pencil" />{title}</summary>
      <form className="form-grid ctis-form-layout" onSubmit={submit}>
        {children}
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <div className="form-actions">
          <CtisButton intent="save" icon="check-circle" busy={saving} type="submit">
            {saving ? "Menyimpan…" : "Simpan"}
          </CtisButton>
        </div>
      </form>
    </details>
  );
}

export function StakeholderMilestoneForm({
  stakeholderId,
  milestone,
  onSaved,
}: {
  stakeholderId: string;
  milestone?: StakeholderMilestone;
  onSaved: () => void;
}) {
  const endpoint = milestone
    ? `/api/v1/stakeholders/${encodeURIComponent(stakeholderId)}/progress/milestones/${encodeURIComponent(milestone.id)}`
    : `/api/v1/stakeholders/${encodeURIComponent(stakeholderId)}/progress/milestones`;
  return (
    <MutationForm endpoint={endpoint} method={milestone ? "PATCH" : "POST"} onSaved={onSaved} title={milestone ? "Edit milestone" : "Tambah milestone"}>
      <label className="field">Milestone kustom<input defaultValue={milestone?.title} maxLength={160} name="title" required /></label>
      <label className="field">Keterangan<textarea defaultValue={milestone?.description ?? ""} maxLength={4000} name="description" /></label>
      <label className="field">
        Status
        <select defaultValue={milestone?.status ?? "planned"} name="status">
          <option value="planned">Direncanakan</option>
          <option value="in_progress">Dalam proses</option>
          <option value="completed">Selesai</option>
          <option value="blocked">Terhambat</option>
        </select>
      </label>
      <label className="field">Target<input defaultValue={shortDate(milestone?.due_at)} name="due_at" type="date" /></label>
      <label className="field">Tanggal selesai<input defaultValue={shortDate(milestone?.completed_at)} name="completed_at" type="date" /></label>
    </MutationForm>
  );
}

export function StakeholderStatusSummaryForm({
  stakeholder,
  onSaved,
}: {
  stakeholder: StakeholderOverviewDto;
  onSaved: () => void;
}) {
  return (
    <MutationForm
      endpoint={`/api/v1/stakeholders/${encodeURIComponent(stakeholder.id)}`}
      method="PATCH"
      onSaved={onSaved}
      title="Edit ringkasan status"
      unchangedFields={{
        submitted_at: stakeholderDateInput(
          stakeholder.submitted_at, stakeholder.submitted_at_precision ?? null,
        ),
        implemented_at: stakeholderDateInput(
          stakeholder.implemented_at, stakeholder.implemented_at_precision ?? null,
        ),
      }}
    >
      <label className="field">
        Status stakeholder
        <select defaultValue={stakeholder.status} name="status" required>
          <option value="active">Aktif</option>
          <option value="expired">Kadaluwarsa</option>
          <option value="in_progress">Proses</option>
          <option value="queued">Antrian</option>
          <option value="interested">Minat</option>
        </select>
      </label>
      <StakeholderFlexibleDateField
        key={`summary-submitted-${stakeholder.id}-${stakeholder.submitted_at}-${stakeholder.submitted_at_precision}`}
        label="Pengajuan" name="submitted_at"
        initialValue={stakeholder.submitted_at}
        precision={stakeholder.submitted_at_precision ?? null} />
      <StakeholderFlexibleDateField
        key={`summary-implemented-${stakeholder.id}-${stakeholder.implemented_at}-${stakeholder.implemented_at_precision}`}
        label="Mulai Implementasi" name="implemented_at"
        initialValue={stakeholder.implemented_at}
        precision={stakeholder.implemented_at_precision ?? null} />
    </MutationForm>
  );
}

export function StakeholderCsirtForm({
  stakeholderId,
  csirt,
  onSaved,
}: {
  stakeholderId: string;
  csirt: StakeholderOverviewDto["csirt"];
  onSaved: () => void;
}) {
  const knownStatuses = ["unverified", "verified", "formed", "not_formed", "verified_demo", "unverified_demo"];
  return (
    <MutationForm
      endpoint={`/api/v1/stakeholders/${encodeURIComponent(stakeholderId)}/csirt`}
      method="PATCH"
      onSaved={onSaved}
      title={csirt ? "Edit informasi CSIRT" : "Tambah informasi CSIRT"}
    >
      <label className="field">Nama tim CSIRT<input defaultValue={csirt?.team_name ?? ""} maxLength={160} name="team_name" required={!csirt} /></label>
      {csirt && knownStatuses.includes(csirt.status) ? (
        <label className="field">
          Status CSIRT
          <select defaultValue={csirt.status} name="status">
            <option value="unverified">Belum terverifikasi</option>
            <option value="verified">Terverifikasi</option>
            <option value="formed">Sudah terbentuk</option>
            <option value="not_formed">Belum terbentuk</option>
            {csirt.is_demo ? <option value="verified_demo">Terverifikasi · DEMO</option> : null}
            {csirt.is_demo ? <option value="unverified_demo">Belum terverifikasi · DEMO</option> : null}
          </select>
        </label>
      ) : null}
      {csirt && !knownStatuses.includes(csirt.status) ? <p className="stakeholder-readonly-note">Status tersimpan: {csirt.status}. Nilai ini tidak diubah oleh form agar status yang belum distandardisasi tetap utuh.</p> : null}
      {!csirt ? (
        <label className="field">
          Status CSIRT
          <select defaultValue="unverified" name="status">
            <option value="unverified">Belum terverifikasi</option>
            <option value="verified">Terverifikasi</option>
            <option value="formed">Sudah terbentuk</option>
            <option value="not_formed">Belum terbentuk</option>
          </select>
        </label>
      ) : null}
      <label className="field">Kontak koordinasi<input defaultValue={csirt?.contact_name ?? ""} maxLength={160} name="contact_name" /></label>
      <label className="field">Email kontak<input defaultValue={csirt?.contact_email ?? ""} maxLength={254} name="contact_email" type="email" /></label>
      <label className="field">Website<input defaultValue={csirt?.website ?? ""} maxLength={2048} name="website" type="url" /></label>
      <label className="field">Verifikasi terakhir<input defaultValue={shortDate(csirt?.last_verified_at)} name="last_verified_at" type="date" /></label>
      <label className="field">Catatan CSIRT<textarea defaultValue={csirt?.notes ?? ""} maxLength={2000} name="notes" /></label>
    </MutationForm>
  );
}

export function StakeholderNdaForm({
  stakeholderId, nda, onSaved, documents, usedDocumentIds = [], preferredDocumentId, initiallyOpen,
}: {
  stakeholderId: string;
  nda?: StakeholderNdaDto;
  onSaved: () => void;
  documents?: StakeholderLinkedDocument[];
  usedDocumentIds?: string[];
  preferredDocumentId?: string;
  initiallyOpen?: boolean;
}) {
  const endpoint = nda
    ? "/api/v1/stakeholders/" + encodeURIComponent(stakeholderId) + "/ndas/" + encodeURIComponent(nda.id)
    : "/api/v1/stakeholders/" + encodeURIComponent(stakeholderId) + "/ndas";
  const [validityType, setValidityType] = useState<NdaValidityType>(nda?.validity_type ?? (nda?.expires_at ? "fixed" : "unknown"));
  const [expiry, setExpiry] = useState(shortDate(nda?.expires_at));
  const options = (documents ?? []).filter(doc => doc.folder_key === "nda-pks" &&
    (!usedDocumentIds.includes(doc.id) || doc.id === nda?.document_id));
  const initialDocument = nda ? nda.document_id ?? "" : options.some(doc => doc.id === preferredDocumentId) ? preferredDocumentId ?? "" : "";
  const legacyNumber = nda && nda.nda_number !== nda.bssn_number && nda.nda_number !== nda.stakeholder_number;
  const validityLabels: Record<NdaValidityType, string> = { fixed: "Memiliki tanggal berakhir", indefinite: "Tanpa batas waktu (sesuai perjanjian)", unknown: "Belum diketahui / belum dikonfirmasi" };
  return (
    <MutationForm endpoint={endpoint} method={nda ? "PATCH" : "POST"} onSaved={onSaved}
      title={nda ? "Edit metadata NDA" : "Tambah metadata NDA"} initiallyOpen={initiallyOpen ?? false}>
      <div className="nda-form-group-title">Nomor perjanjian · isi minimal satu nomor yang diketahui</div>
      <label className="field">Nomor NDA BSSN<input defaultValue={nda?.bssn_number ?? ""} maxLength={120} name="bssn_number" /></label>
      <label className="field">Nomor NDA Stakeholder<input defaultValue={nda?.stakeholder_number ?? ""} maxLength={120} name="stakeholder_number" /></label>
      {legacyNumber && nda ? <label className="field">Nomor/referensi lama (belum dipetakan)<input defaultValue={nda.nda_number} name="nda_number" maxLength={120} required /><small>Pertahankan referensi lama; isi kedua nomor sesuai dokumen sebenarnya.</small></label> : null}
      <div className="nda-form-group-title">Pejabat penandatangan</div>
      <label className="field">Nama pejabat BSSN<input defaultValue={nda?.bssn_signer_name ?? ""} maxLength={160} name="bssn_signer_name" /></label>
      <label className="field">Jabatan pejabat BSSN<input defaultValue={nda?.bssn_signer_title ?? ""} maxLength={160} name="bssn_signer_title" /></label>
      <label className="field">Nama pejabat stakeholder<input defaultValue={nda?.stakeholder_signer_name ?? ""} maxLength={160} name="stakeholder_signer_name" /></label>
      <label className="field">Jabatan pejabat stakeholder<input defaultValue={nda?.stakeholder_signer_title ?? ""} maxLength={160} name="stakeholder_signer_title" /></label>
      <div className="nda-form-group-title">Tanggal dan masa berlaku</div>
      <label className="field">Tanggal ditandatangani<input defaultValue={shortDate(nda?.signed_at)} name="signed_at" type="date" /></label>
      <label className="field">Berlaku mulai<input defaultValue={shortDate(nda?.effective_at)} name="effective_at" type="date" /></label>
      <label className="field">Jenis masa berlaku<select name="validity_type" value={validityType} onChange={event => setValidityType(event.target.value as NdaValidityType)}>
        {ndaValidityTypes.map(value => <option key={value} value={value}>{validityLabels[value]}</option>)}
      </select></label>
      <label className="field">Berlaku hingga<input name="expires_at" type="date" value={validityType === "fixed" ? expiry : ""}
        onChange={event => setExpiry(event.target.value)} required={validityType === "fixed"} disabled={validityType !== "fixed"} /></label>
      {validityType !== "fixed" ? <input type="hidden" name="expires_at" value="" /> : null}
      <div className="nda-form-group-title">Dokumen dan informasi pendukung</div>
      {documents !== undefined ? <label className="field">Dokumen NDA/PKS dari Pusat Dokumen
        <select name="document_id" defaultValue={initialDocument}>
          <option value="">Belum dikaitkan ke catatan perjanjian</option>
          {nda?.document_id && !options.some(doc => doc.id === nda.document_id) ? <option value={nda.document_id}>Dokumen yang sudah terkait (tidak tersedia dalam daftar)</option> : null}
          {options.map(doc => <option key={doc.id} value={doc.id}>{doc.title} · {doc.file_name}</option>)}
        </select><small>Gunakan dokumen yang sudah terhubung ke stakeholder. Tidak membuat salinan file atau persetujuan baru.</small>
      </label> : <p className="nda-form-group-title">Daftar dokumen belum tersedia. Referensi yang sudah terkait tidak diubah.</p>}
      <label className="field">Pemilik metadata<input defaultValue={nda?.owner_name ?? ""} maxLength={160} name="owner_name" /></label>
      <label className="field">Referensi tambahan / lama<input defaultValue={nda?.document_reference ?? ""} maxLength={240} name="document_reference" /></label>
      <label className="field">Klasifikasi<input defaultValue={nda?.classification ?? ""} maxLength={80} name="classification" /></label>
      <label className="field">Catatan<textarea defaultValue={nda?.notes ?? ""} maxLength={2000} name="notes" /></label>
    </MutationForm>
  );
}

export function StakeholderIpAssetForm({
  stakeholderId,
  asset,
  onSaved,
}: {
  stakeholderId: string;
  asset?: StakeholderIpAssetDto;
  onSaved: () => void;
}) {
  const endpoint = asset
    ? `/api/v1/stakeholders/${encodeURIComponent(stakeholderId)}/ip-assets/${encodeURIComponent(asset.id)}`
    : `/api/v1/stakeholders/${encodeURIComponent(stakeholderId)}/ip-assets`;
  return (
    <MutationForm endpoint={endpoint} method={asset ? "PATCH" : "POST"} onSaved={onSaved} title={asset ? "Edit metadata aset" : "Tambah aset whitelist"}>
      <label className="field">Alamat IP / CIDR<input defaultValue={asset?.ip_cidr ?? ""} maxLength={50} name="ip_cidr" required /></label>
      <label className="field">Domain terkait<input defaultValue={asset?.domain_name ?? ""} maxLength={253} name="domain_name" /></label>
      <label className="field">Nama aset<input defaultValue={asset?.label ?? ""} maxLength={160} name="label" required /></label>
      <label className="field">Lingkungan<input defaultValue={asset?.environment ?? ""} maxLength={80} name="environment" /></label>
      <label className="field">Klasifikasi<input defaultValue={asset?.classification ?? ""} maxLength={80} name="classification" /></label>
      <label className="field">Verifikasi aset<input defaultValue={shortDate(asset?.verified_at)} name="verified_at" type="date" /></label>
      <label className="field">Catatan aset<textarea defaultValue={asset?.notes ?? ""} maxLength={2000} name="notes" /></label>
      {!asset ? <label className="field">Tujuan pengajuan whitelist<textarea maxLength={500} name="purpose" /></label> : null}
    </MutationForm>
  );
}
