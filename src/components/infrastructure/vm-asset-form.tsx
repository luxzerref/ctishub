"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import type { VmAssetDto } from "@/components/infrastructure/vm-asset-types";
import { ReferenceSelect } from "@/components/ui/reference-select";
import { CtisButton, CtisFormSection } from "@/components/ui/ctis-actions";

export function VmAssetForm({
  asset,
  onCancel,
  onSaved,
}: {
  asset?: VmAssetDto;
  onCancel?: () => void;
  onSaved?: () => void;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setError("");
    setSaving(true);
    const form = new FormData(event.currentTarget);
    const nullable = (name: string) => {
      const value = String(form.get(name) ?? "").trim();
      return value || null;
    };
    const payload = {
      asset_code: nullable("asset_code"),
      name: String(form.get("name") ?? "").trim(),
      hostname: nullable("hostname"),
      ip_address: nullable("ip_address"),
      username: nullable("username"),
      operating_system: nullable("operating_system"),
      hypervisor: nullable("hypervisor"),
      environment: nullable("environment"),
      v_cpu: String(form.get("v_cpu") ?? "") ? Number(form.get("v_cpu")) : null,
      ram_gb: String(form.get("ram_gb") ?? "") || null,
      storage_gb: String(form.get("storage_gb") ?? "") || null,
      status: String(form.get("status") ?? ""),
      notes: nullable("notes"),
      location: nullable("location"),
      owner: nullable("owner"),
    };
    try {
      const response = await fetch(
        asset
          ? `/api/v1/infrastructure/vm-assets/${encodeURIComponent(asset.id)}`
          : "/api/v1/infrastructure/vm-assets",
        {
          method: asset ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const result = (await response.json().catch(() => null)) as {
        data?: { id?: string };
        error?: { code?: string };
      } | null;
      if (!response.ok) {
        setError(
          response.status === 403
            ? "Akun Anda belum memiliki permission untuk menyimpan data VM."
            : result?.error?.code === "CONFLICT"
              ? "Kode inventaris tersebut sudah digunakan."
              : "VM belum berhasil disimpan. Periksa isian dan coba lagi.",
        );
        return;
      }
      if (asset) {
        onSaved?.();
        router.refresh();
      } else if (result?.data?.id) {
        router.push(`/infrastructure/${encodeURIComponent(result.data.id)}`);
        router.refresh();
      } else {
        setError("VM tersimpan, tetapi respons server tidak memuat identitas VM.");
      }
    } catch {
      setError("Layanan tidak dapat dijangkau. Coba kembali.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="vm-asset-form-title" className="panel vm-asset-form-panel ctis-form-panel">
      <div className="panel-head">
        <div>
          <h2 id="vm-asset-form-title">{asset ? "Edit VM" : "Data VM"}</h2>
          <p>Isi hanya kode inventaris dan nama VM; detail teknis dapat ditambahkan nanti.</p>
        </div>
      </div>
      <form className="form-grid vm-asset-form ctis-form-layout" onSubmit={submit}>
        <CtisFormSection title="Identitas dan Status VM" description="Detail utama inventaris infrastruktur." icon="monitor" />
        <p className="vm-form-wide">Kolom wajib: Kode Inventaris dan Nama VM. Status default Running.</p>
        <label className="field">
          Kode Inventaris
          <input
            autoComplete="off"
            defaultValue={asset?.assetCode ?? ""}
            maxLength={64}
            name="asset_code"
            required
          />
        </label>
        <label className="field">
          Nama VM
          <input
            autoComplete="off"
            defaultValue={asset?.name ?? ""}
            maxLength={160}
            name="name"
            required
          />
        </label>
        <label className="field">
          Status
          <select defaultValue={asset?.status ?? "running"} name="status" required>
            <option value="running">Running</option>
            <option value="maintenance">Maintenance</option>
            <option value="stopped">Stopped</option>
            <option value="active">Aktif</option>
            {asset?.status && !["running", "maintenance", "stopped", "active"].includes(asset.status.toLowerCase()) ? (
              <option value={asset.status}>{asset.status}</option>
            ) : null}
          </select>
        </label>
        <details className="vm-form-wide">
          <summary>Informasi tambahan (opsional)</summary>
          <div className="form-grid">
        <label className="field">
          Hostname
          <input
            autoComplete="off"
            defaultValue={asset?.hostname ?? ""}
            maxLength={253}
            name="hostname"
          />
        </label>
        <label className="field">
          IP Address
          <input
            autoComplete="off"
            defaultValue={asset?.ipAddress ?? ""}
            maxLength={45}
            name="ip_address"
          />
        </label>
        <label className="field">
          Username
          <input
            autoComplete="off"
            defaultValue={asset?.username ?? ""}
            maxLength={160}
            name="username"
          />
        </label>
        <label className="field">
          Operating System
          <ReferenceSelect category="vm_operating_system" currentValue={asset?.operatingSystem ?? ""} name="operating_system" />
        </label>
        <label className="field">
          Hypervisor
          <ReferenceSelect category="vm_hypervisor" currentValue={asset?.hypervisor ?? ""} name="hypervisor" />
        </label>
        <label className="field">
          Environment
          <ReferenceSelect category="vm_environment" currentValue={asset?.environment ?? ""} name="environment" />
        </label>
        <label className="field">
          vCPU
          <input defaultValue={asset?.vCPU ?? ""} max={4096} min={1} name="v_cpu" type="number" />
        </label>
        <label className="field">
          RAM (GB)
          <input
            defaultValue={asset?.ramGB ?? ""}
            max="99999999.99"
            min="0.01"
            name="ram_gb"
            step="0.01"
            type="number"
          />
        </label>
        <label className="field">
          Storage (GB)
          <input
            defaultValue={asset?.storageGB ?? ""}
            max="99999999.99"
            min="0.01"
            name="storage_gb"
            step="0.01"
            type="number"
          />
        </label>

        <label className="field">
          Lokasi
          <input
            autoComplete="off"
            defaultValue={asset?.location ?? ""}
            maxLength={240}
            name="location"
          />
        </label>
        <label className="field">
          Pemilik / PIC
          <input
            autoComplete="off"
            defaultValue={asset?.owner ?? ""}
            maxLength={160}
            name="owner"
          />
        </label>
        <label className="field vm-form-wide">
          Keterangan
          <textarea defaultValue={asset?.notes ?? ""} maxLength={8000} name="notes" />
        </label>
          </div>
        </details>
        {error ? (
          <p className="form-error vm-form-wide" role="alert">
            {error}
          </p>
        ) : null}
        <div className="form-actions vm-form-wide">
          {onCancel ? (
            <CtisButton intent="neutral" disabled={saving} onClick={onCancel}>
              Batal
            </CtisButton>
          ) : null}
          <CtisButton intent="save" icon="check-circle" busy={saving} type="submit">
            {saving ? "Menyimpan…" : asset ? "Simpan perubahan" : "Simpan VM"}
          </CtisButton>
        </div>
      </form>
    </section>
  );
}
