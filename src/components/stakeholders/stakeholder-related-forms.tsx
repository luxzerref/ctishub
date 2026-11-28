"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { stakeholderDateInput } from "@/modules/stakeholders/year";
import { StakeholderFlexibleDateField } from "@/components/stakeholders/stakeholder-flexible-date-field";
import { CtisButton } from "@/components/ui/ctis-actions";
import { Icon } from "@/components/ui/icon";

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
}: {
  title: string;
  children: ReactNode;
  endpoint: string;
  method: "POST" | "PATCH";
  onSaved: () => void;
  unchangedFields?: Record<string, string>;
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
    <details className="stakeholder-related-form ctis-inline-form">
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
  stakeholderId,
  nda,
  onSaved,
}: {
  stakeholderId: string;
  nda?: StakeholderNdaDto;
  onSaved: () => void;
}) {
  const endpoint = nda
    ? `/api/v1/stakeholders/${encodeURIComponent(stakeholderId)}/ndas/${encodeURIComponent(nda.id)}`
    : `/api/v1/stakeholders/${encodeURIComponent(stakeholderId)}/ndas`;
  return (
    <MutationForm endpoint={endpoint} method={nda ? "PATCH" : "POST"} onSaved={onSaved} title={nda ? "Edit metadata NDA" : "Tambah metadata NDA"}>
      <label className="field">Nomor/referensi NDA<input defaultValue={nda?.nda_number} maxLength={120} name="nda_number" required /></label>
      <label className="field">Tanggal ditandatangani<input defaultValue={shortDate(nda?.signed_at)} name="signed_at" type="date" /></label>
      <label className="field">Berlaku mulai<input defaultValue={shortDate(nda?.effective_at)} name="effective_at" type="date" /></label>
      <label className="field">Berlaku hingga<input defaultValue={shortDate(nda?.expires_at)} name="expires_at" type="date" /></label>
      <label className="field">Pemilik metadata<input defaultValue={nda?.owner_name ?? ""} maxLength={160} name="owner_name" /></label>
      <label className="field">Referensi dokumen<input defaultValue={nda?.document_reference ?? ""} maxLength={240} name="document_reference" /></label>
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
