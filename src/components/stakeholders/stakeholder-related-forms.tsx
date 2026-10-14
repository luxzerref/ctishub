"use client";

import { useState, type FormEvent, type ReactNode } from "react";

import type {
  StakeholderIpAssetDto,
  StakeholderNdaDto,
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
}: {
  title: string;
  children: ReactNode;
  endpoint: string;
  method: "POST" | "PATCH";
  onSaved: () => void;
}) {
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    const payload = Object.fromEntries(
      Object.entries(values).map(([key, value]) => [key, typeof value === "string" && value.trim() === "" ? null : value]),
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
    <details className="stakeholder-related-form">
      <summary>{title}</summary>
      <form className="form-grid" onSubmit={submit}>
        {children}
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <div className="form-actions">
          <button className="action-button" disabled={saving} type="submit">
            {saving ? "Menyimpan…" : "Simpan"}
          </button>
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
    <MutationForm endpoint={endpoint} method={asset ? "PATCH" : "POST"} onSaved={onSaved} title={asset ? "Edit metadata aset" : "Tambah aset IP"}>
      <label className="field">Alamat IP / CIDR<input defaultValue={asset?.ip_cidr ?? ""} maxLength={50} name="ip_cidr" required /></label>
      <label className="field">Domain terkait<input defaultValue={asset?.domain_name ?? ""} maxLength={253} name="domain_name" /></label>
      <label className="field">Nama aset<input defaultValue={asset?.label ?? ""} maxLength={160} name="label" required /></label>
      <label className="field">Lingkungan<input defaultValue={asset?.environment ?? ""} maxLength={80} name="environment" /></label>
      {!asset ? <label className="field">Tujuan pengajuan whitelist<textarea maxLength={500} name="purpose" /></label> : null}
    </MutationForm>
  );
}
