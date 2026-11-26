"use client";

import { useState, type FormEvent } from "react";

import { ReferenceSelect } from "@/components/ui/reference-select";
import { StakeholderProfileFields } from "@/components/stakeholders/stakeholder-profile-fields";
import { readCreatedStakeholderId, type CreatedStakeholderNotice } from "@/modules/stakeholders/creation-notice";

import type { StakeholderStatusFilter } from "@/modules/stakeholders/read";

const statusLabels: Record<StakeholderStatusFilter, string> = {
  active: "Aktif",
  expired: "Kadaluwarsa",
  in_progress: "Proses",
  queued: "Antrian",
  interested: "Minat",
};

export type StakeholderFormSector = { id: string; name: string };

export function StakeholderCreateForm({
  sectors,
  onCancel,
  onCreated,
}: {
  sectors: StakeholderFormSector[];
  onCancel: () => void;
  onCreated: (created: CreatedStakeholderNotice) => void;
}) {
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [selectedSector, setSelectedSector] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const payload = {
      code: String(form.get("code") ?? ""),
      name: String(form.get("name") ?? ""),
      legal_name: String(form.get("legal_name") ?? "") || null,
      sector_id: String(form.get("sector_id") ?? "") || null,
      stakeholder_type: String(form.get("stakeholder_type") ?? "") || null,
      ownership_type: String(form.get("ownership_type") ?? "") || null,
      industry_subsector: String(form.get("industry_subsector") ?? "") || null,
      parent_stakeholder_id: String(form.get("parent_stakeholder_id") ?? "") || null,
      pic_name: String(form.get("pic_name") ?? "") || null,
      status: String(form.get("status") ?? ""),
      submitted_at: String(form.get("submitted_at") ?? "") || null,
      implemented_at: String(form.get("implemented_at") ?? "") || null,
    };

    try {
      const response = await fetch("/api/v1/stakeholders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        setError(response.status === 409
          ? "Kode atau nama stakeholder sudah digunakan."
          : response.status === 403
            ? "Akun Anda belum memiliki akses untuk menambah stakeholder."
            : "Stakeholder belum berhasil disimpan. Pastikan sektor, jenis organisasi dan kode terisi benar.");
        return;
      }
      // A 201 response means the record was saved even if JSON cannot be decoded.
      // Never resubmit a successful mutation solely because the profile ID is unavailable.
      const responseBody: unknown = await response.json().catch(() => null);
      onCreated({
        id: readCreatedStakeholderId(responseBody),
        name: payload.name.trim(),
      });
    } catch {
      setError("Layanan tidak dapat dijangkau. Coba kembali.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="stakeholder-create-title" className="panel stakeholder-create-panel">
      <div className="panel-head">
        <div><h2 id="stakeholder-create-title">Tambah stakeholder</h2><p>Isian divalidasi dan dicatat di riwayat.</p></div>
      </div>
      <form className="form-grid stakeholder-mutation-form" onSubmit={submit}>
        <label className="field">
          Kode internal
          <input autoComplete="off" maxLength={64} name="code" pattern="[A-Za-z0-9][A-Za-z0-9_-]{1,63}" required />
          <small className="stakeholder-internal-hint">Untuk identifikasi database, tidak tampil di tabel/profil.</small>
        </label>
        <label className="field">
          Nama singkat / alias
          <input maxLength={160} name="name" placeholder="Mis. KEMENKEU" required />
        </label>
        <label className="field">
          Nama lengkap / resmi
          <input maxLength={200} name="legal_name" placeholder="Mis. Kementerian Keuangan" />
        </label>
        <label className="field">
          Sektor
          <select name="sector_id" required value={selectedSector} onChange={(event) => setSelectedSector(event.target.value)}>
            <option value="">Belum ditetapkan</option>
            {sectors.map((sector) => <option key={sector.id} value={sector.id}>{sector.name}</option>)}
          </select>
        </label>
        <label className="field">
          Jenis Organisasi
          <ReferenceSelect category="organization_type" name="stakeholder_type" optional={false} placeholder="Pilih jenis organisasi" />
        </label>
        <StakeholderProfileFields sectorId={selectedSector} />
        <label className="field">
          PIC
          <input maxLength={160} name="pic_name" />
        </label>
        <label className="field">
          Status
          <select defaultValue="interested" name="status" required>
            {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="field">
          Tahun Pengajuan
          <input name="submitted_at" type="number" inputMode="numeric"
            min={1000} max={9999} step={1} placeholder="Contoh: 2023" />
        </label>
        <label className="field">
          Tahun Mulai Implementasi
          <input name="implemented_at" type="number" inputMode="numeric"
            min={1000} max={9999} step={1} placeholder="Contoh: 2024" />
        </label>
        <p className="stakeholder-readonly-note">Isi tahun saja (YYYY). Kedua kolom opsional; tahun implementasi tidak boleh lebih awal dari tahun pengajuan.</p>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <div className="form-actions">
          <button className="action-button secondary" disabled={saving} onClick={onCancel} type="button">Batal</button>
          <button className="action-button" disabled={saving} type="submit">{saving ? "Menyimpan…" : "Simpan stakeholder"}</button>
        </div>
      </form>
    </section>
  );
}
