"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

import type { StakeholderOverviewDto } from "@/modules/stakeholders/read";
import type { StakeholderFormSector } from "@/components/stakeholders/stakeholder-create-form";
import { stakeholderStatuses } from "@/modules/stakeholders/contract";
import { ReferenceSelect } from "@/components/ui/reference-select";
import { StakeholderProfileFields } from "@/components/stakeholders/stakeholder-profile-fields";
import { StakeholderFlexibleDateField } from "@/components/stakeholders/stakeholder-flexible-date-field";
import { CtisButton, CtisFormSection } from "@/components/ui/ctis-actions";
import { StakeholderAvatar } from "@/components/stakeholders/stakeholder-avatar";
import { stakeholderDateInput } from "@/modules/stakeholders/year";
import {
  MAX_STAKEHOLDER_LOGO_SOURCE_BYTES,
  normalizeStakeholderLogo,
  stakeholderLogoSourceAllowed,
  StakeholderLogoConversionError,
} from "@/modules/stakeholders/logo-client";

const statusLabels: Record<string, string> = {
  active: "Aktif",
  expired: "Kadaluwarsa",
  in_progress: "Proses",
  queued: "Antrian",
  interested: "Minat",
};

export function StakeholderEditForm({
  stakeholder,
  onCancel,
  onUpdated,
  onLogoChanged,
}: {
  stakeholder: StakeholderOverviewDto;
  onCancel: () => void;
  onUpdated: () => void;
  onLogoChanged: (logoUrl: string | null) => void;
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
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [logoSaving, setLogoSaving] = useState(false);
  const [logoError, setLogoError] = useState("");
  const [logoMessage, setLogoMessage] = useState("");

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

  async function changeLogo(method: "PUT" | "DELETE") {
    setLogoError("");
    setLogoMessage("");
    if (method === "PUT" && (!logoFile || !stakeholderLogoSourceAllowed(logoFile))) {
      setLogoError("Pilih logo PNG, JPG/JPEG, JFIF, atau WebP maksimal 5 MB.");
      return;
    }
    setLogoSaving(true);
    try {
      // The QA API continues to require PNG. Browsers normalize other formats
      // and reduce image dimensions before calling that existing endpoint.
      const uploadBytes = method === "PUT" && logoFile
        ? await normalizeStakeholderLogo(logoFile)
        : null;
      const response = await fetch(`/api/v1/stakeholders/${encodeURIComponent(stakeholder.id)}/logo`, {
        method,
        ...(uploadBytes
          ? { headers: { "Content-Type": "image/png" }, body: uploadBytes }
          : {}),
      });
      if (!response.ok) {
        setLogoError(response.status === 403
          ? "Akun tidak diizinkan mengganti logo instansi."
          : response.status === 413 || response.status === 415
            ? "Logo tidak valid. Pilih PNG, JPG/JPEG, JFIF, atau WebP maksimal 5 MB; gambar akan diperkecil otomatis."
            : "Logo belum berhasil disimpan. Coba kembali.");
        return;
      }
      const data: { data?: { logo_url?: string } } | null =
        method === "PUT" ? await response.json().catch(() => null) : null;
      const logoUrl = method === "DELETE" ? null : data?.data?.logo_url;
      if (method === "PUT" && !logoUrl) {
        setLogoError("Logo tersimpan, tetapi tautan preview belum tersedia. Muat ulang halaman.");
        return;
      }
      setLogoFile(null);
      if (logoInputRef.current) logoInputRef.current.value = "";
      setLogoMessage(method === "DELETE" ? "Logo dikembalikan ke gambar default." : "Logo instansi berhasil diperbarui.");
      onLogoChanged(logoUrl ?? null);
    } catch (caught) {
      setLogoError(caught instanceof StakeholderLogoConversionError
        ? caught.message
        : "Layanan tidak dapat dijangkau. Coba kembali.");
    } finally {
      setLogoSaving(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const submittedValue = String(form.get("submitted_at") ?? "").trim();
    const implementedValue = String(form.get("implemented_at") ?? "").trim();
    const payload = {
      code: String(form.get("code") ?? ""),
      name: String(form.get("name") ?? ""),
      legal_name: String(form.get("legal_name") ?? "") || null,
      sector_id: String(form.get("sector_id") ?? "") || null,
      stakeholder_type: String(form.get("stakeholder_type") ?? "") || null,
      ownership_type: String(form.get("ownership_type") ?? "") || null,
      industry_subsector: String(form.get("industry_subsector") ?? "") || null,
      pembina_sektor: String(form.get("pembina_sektor") ?? "") || null,
      labeling_ctis: String(form.get("labeling_ctis") ?? "") || null,
      parent_stakeholder_id: String(form.get("parent_stakeholder_id") ?? "") || null,
      pic_name: String(form.get("pic_name") ?? "") || null,
      status: String(form.get("status") ?? ""),
      // Omit unchanged inputs to preserve exact legacy dates and precision.
      ...(submittedValue !== stakeholderDateInput(
        stakeholder.submitted_at, stakeholder.submitted_at_precision ?? null,
      ) ? { submitted_at: submittedValue || null } : {}),
      ...(implementedValue !== stakeholderDateInput(
        stakeholder.implemented_at, stakeholder.implemented_at_precision ?? null,
      ) ? { implemented_at: implementedValue || null } : {}),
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
    <section aria-labelledby="stakeholder-edit-title" className="panel stakeholder-create-panel ctis-form-panel">
      <div className="panel-head"><div><h2 id="stakeholder-edit-title">Edit stakeholder</h2><p>Perubahan dicatat pada riwayat aktivitas dan audit.</p></div></div>
      <form className="form-grid stakeholder-mutation-form ctis-form-layout" onSubmit={submit}>
        <fieldset className="stakeholder-logo-editor">
          <legend>Logo instansi</legend>
          <div className="stakeholder-logo-editor-preview">
            <StakeholderAvatar large name={stakeholder.name} logoUrl={stakeholder.logo_url} />
            <div>
              <strong>{stakeholder.logo_url ? "Logo saat ini" : "Gambar default instansi"}</strong>
              <p>Unggah PNG, JPG/JPEG, JFIF, atau WebP (maksimal 5 MB). Logo otomatis diubah menjadi PNG dan diperkecil hingga maksimal 1024 × 1024 px / 512 KB.</p>
              <small>Logo disimpan terpisah dari profil dan setiap perubahan dicatat di Audit Log.</small>
            </div>
          </div>
          <label className="field">
            Pilih gambar logo
            <input
              ref={logoInputRef}
              accept=".png,.jpg,.jpeg,.jfif,.webp,image/png,image/jpeg,image/webp"
              aria-label="Pilih logo instansi PNG JPG JPEG JFIF atau WebP"
              disabled={logoSaving}
              onChange={(event) => {
                const chosen = event.currentTarget.files?.[0] ?? null;
                setLogoFile(chosen);
                setLogoError(chosen && !stakeholderLogoSourceAllowed(chosen)
                  ? `Format/ukuran tidak didukung. Maksimal ${Math.round(MAX_STAKEHOLDER_LOGO_SOURCE_BYTES / (1024 * 1024))} MB, PNG/JPG/JPEG/JFIF/WebP.`
                  : "");
                setLogoMessage("");
              }}
              type="file"
            />
          </label>
          {logoFile ? (
            <p className="stakeholder-logo-selection" role="status">
              File dipilih: {logoFile.name}. Klik Unggah logo untuk memproses dan menyimpan.
            </p>
          ) : null}
          <div className="stakeholder-logo-editor-actions">
            <button className="action-button secondary"
              disabled={!logoFile || !stakeholderLogoSourceAllowed(logoFile) || logoSaving || saving}
              onClick={() => void changeLogo("PUT")} type="button">
              {logoSaving ? "Memproses…" : "Unggah logo"}
            </button>
            {stakeholder.logo_url ? (
              <button className="tiny-button" disabled={logoSaving || saving}
                onClick={() => void changeLogo("DELETE")} type="button">Gunakan gambar default</button>
            ) : null}
          </div>
          {logoError ? <p className="form-error" role="alert">{logoError}</p> : null}
          {logoMessage ? <p className="stakeholder-logo-message" role="status">{logoMessage}</p> : null}
        </fieldset>
        <CtisFormSection title="Identitas Organisasi" description="Identitas dan informasi klasifikasi stakeholder." icon="building" />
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
            required
          >
            <option value="">{sectorsLoading ? "Memuat sektor…" : "Belum ditetapkan"}</option>
            {sectors.map((sector) => <option key={sector.id} value={sector.id}>{sector.name}</option>)}
          </select>
        </label>
        {sectorLoadError ? <p className="form-error" role="alert">Daftar sektor tidak dapat dimuat. Coba muat ulang halaman.</p> : null}
        <label className="field">
          Jenis Organisasi
          <ReferenceSelect category="organization_type"
            currentValue={stakeholder.stakeholder_type}
            name="stakeholder_type" optional={false} />
        </label>
        <CtisFormSection title="Klasifikasi dan Pembinaan" description="Kelola jenis, pembina, dan labeling organisasi." icon="layers" />
        <StakeholderProfileFields key={stakeholder.id} sectorId={selectedSectorId}
          initialSectorId={currentSectorId}
          initialOwnership={stakeholder.ownership_type}
          initialSubsector={stakeholder.industry_subsector}
          initialSupervisor={stakeholder.pembina_sektor}
          initialLabel={stakeholder.labeling_ctis}
          initialParent={stakeholder.parent_stakeholder}
          stakeholderId={stakeholder.id} />
        <CtisFormSection title="Progres Implementasi" description="Status dan tahun mulai implementasi." icon="chart" />
        <label className="field">PIC<input defaultValue={stakeholder.pic_name ?? ""} maxLength={160} name="pic_name" /></label>
        <label className="field">
          Status
          <select defaultValue={stakeholder.status} name="status" required>
            {stakeholderStatuses.map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}
          </select>
        </label>
        <StakeholderFlexibleDateField key={`submitted-${stakeholder.id}-${stakeholder.submitted_at}-${stakeholder.submitted_at_precision}`}
          label="Pengajuan" name="submitted_at"
          initialValue={stakeholder.submitted_at}
          precision={stakeholder.submitted_at_precision ?? null} />
        <StakeholderFlexibleDateField key={`implemented-${stakeholder.id}-${stakeholder.implemented_at}-${stakeholder.implemented_at_precision}`}
          label="Mulai Implementasi" name="implemented_at"
          initialValue={stakeholder.implemented_at}
          precision={stakeholder.implemented_at_precision ?? null} />
        <label className="field">Keterangan<textarea defaultValue={stakeholder.description ?? ""} maxLength={4000} name="notes" /></label>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <div className="form-actions">
          <CtisButton intent="neutral" disabled={saving || logoSaving} onClick={onCancel}>Batal</CtisButton>
          <CtisButton intent="save" icon="check-circle" busy={saving}
            disabled={logoSaving || sectorsLoading || sectorLoadError} type="submit">
            {saving ? "Menyimpan…" : "Simpan perubahan"}
          </CtisButton>
        </div>
      </form>
    </section>
  );
}
