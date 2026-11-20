"use client";

import { useEffect, useState, type FormEvent } from "react";

import type { StakeholderOverviewDto } from "@/modules/stakeholders/read";
import type { StakeholderFormSector } from "@/components/stakeholders/stakeholder-create-form";
import { stakeholderStatuses } from "@/modules/stakeholders/contract";
import { ReferenceSelect } from "@/components/ui/reference-select";

const statusLabels: Record<string, string> = {
  active: "Aktif",
  expired: "Kadaluwarsa",
  in_progress: "Proses",
  queued: "Antrian",
  interested: "Minat",
};

function dateInput(value: string | null): string {
  return value ? value.slice(0, 10) : "";
}

export function StakeholderEditForm({
  stakeholder,
  onCancel,
  onUpdated,
}: {
  stakeholder: StakeholderOverviewDto;
  onCancel: () => void;
  onUpdated: () => void;
}) {
  const currentSectorId = stakeholder.sector_id ?? stakeholder.sector?.id ?? "";
  const [selectedSectorId, setSelectedSectorId] = useState(currentSectorId);
  const [sectors, setSectors] = useState<StakeholderFormSector[]>(
    stakeholder.sector && currentSectorId
      ? [{ id: currentSectorId, name: stakeholder.sector.name }]
      : [],
  );
  const [sectorsLoading, setSectorsLoading] = useState(true);
  const [sectorLoadError, setSectorLoadError] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setSelectedSectorId(currentSectorId);
  }, [currentSectorId]);

  useEffect(() => {
    const controller = new AbortController();
    setSectorsLoading(true);
    setSectorLoadError(false);
    fetch("/api/v1/stakeholders/sectors", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Sector request failed.");
        const result = await response.json() as { data: StakeholderFormSector[] };
        if (!controller.signal.aborted) {
          const choices = [...result.data];
          if (currentSectorId && stakeholder.sector &&
              !choices.some((item) => item.id === currentSectorId)) {
            choices.push({
              id: currentSectorId,
              name: stakeholder.sector.name + " (nonaktif)",
            });
          }
          setSectors(choices);
          setSectorsLoading(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setSectorLoadError(true);
          setSectorsLoading(false);
        }
      });
    return () => controller.abort();
  }, [currentSectorId, stakeholder.sector?.id, stakeholder.sector?.name]);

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
      pic_name: String(form.get("pic_name") ?? "") || null,
      status: String(form.get("status") ?? ""),
      submitted_at: String(form.get("submitted_at") ?? "") || null,
      implemented_at: String(form.get("implemented_at") ?? "") || null,
      notes: String(form.get("notes") ?? "") || null,
    };

    try {
      const response = await fetch(`/api/v1/stakeholders/${encodeURIComponent(stakeholder.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        setError(response.status === 409
          ? "Kode atau nama stakeholder sudah digunakan."
          : response.status === 403
            ? "Akun Anda belum memiliki akses untuk mengubah stakeholder."
            : "Perubahan belum berhasil disimpan. Periksa isian dan coba lagi.");
        return;
      }
      onUpdated();
    } catch {
      setError("Layanan tidak dapat dijangkau. Coba kembali.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="stakeholder-edit-title" className="panel stakeholder-create-panel">
      <div className="panel-head"><div><h2 id="stakeholder-edit-title">Edit stakeholder</h2><p>Perubahan dicatat pada riwayat aktivitas dan audit.</p></div></div>
      <form className="form-grid stakeholder-mutation-form" onSubmit={submit}>
        <label className="field">Kode internal
          <input defaultValue={stakeholder.stakeholder_code} maxLength={64} name="code" pattern="[A-Za-z0-9][A-Za-z0-9_-]{1,63}" required />
          <small className="stakeholder-internal-hint">Tidak tampil di tabel/profil; edit hanya jika perlu.</small>
        </label>
        <label className="field">Nama singkat / alias<input defaultValue={stakeholder.name} maxLength={160} name="name" required /></label>
        <label className="field">Nama lengkap / resmi
          <input defaultValue={stakeholder.legal_name ?? ""} maxLength={200} name="legal_name" placeholder="Mis. Kementerian Keuangan" />
        </label>
        <label className="field">
          Sektor
          <select
            disabled={sectorsLoading || sectorLoadError}
            name="sector_id"
            onChange={(event) => setSelectedSectorId(event.target.value)}
            value={selectedSectorId}
          >
            <option value="">{sectorsLoading ? "Memuat sektor…" : "Belum ditetapkan"}</option>
            {sectors.map((sector) => <option key={sector.id} value={sector.id}>{sector.name}</option>)}
          </select>
        </label>
        {sectorLoadError ? <p className="form-error" role="alert">Daftar sektor tidak dapat dimuat. Coba muat ulang halaman.</p> : null}
        <label className="field">
          Jenis Organisasi
          <ReferenceSelect category="organization_type"
            currentValue={stakeholder.stakeholder_type ?? "organization"}
            name="stakeholder_type" optional={false} />
        </label>
        <label className="field">PIC<input defaultValue={stakeholder.pic_name ?? ""} maxLength={160} name="pic_name" /></label>
        <label className="field">
          Status
          <select defaultValue={stakeholder.status} name="status" required>
            {stakeholderStatuses.map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}
          </select>
        </label>
        <label className="field">Tanggal pengajuan<input defaultValue={dateInput(stakeholder.submitted_at)} name="submitted_at" type="date" /></label>
        <label className="field">Mulai implementasi<input defaultValue={dateInput(stakeholder.implemented_at)} name="implemented_at" type="date" /></label>
        <label className="field">Keterangan<textarea defaultValue={stakeholder.description ?? ""} maxLength={4000} name="notes" /></label>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <div className="form-actions">
          <button className="action-button secondary" disabled={saving} onClick={onCancel} type="button">Batal</button>
          <button className="action-button" disabled={saving || sectorsLoading || sectorLoadError} type="submit">{saving ? "Menyimpan…" : "Simpan perubahan"}</button>
        </div>
      </form>
    </section>
  );
}
