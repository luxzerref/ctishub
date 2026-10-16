"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import type { VmAssetDto } from "@/components/infrastructure/vm-asset-types";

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
    <section aria-labelledby="vm-asset-form-title" className="panel vm-asset-form-panel">
      <div className="panel-head">
        <div>
          <h2 id="vm-asset-form-title">{asset ? "Edit VM" : "Data VM"}</h2>
          <p>Informasi disimpan ke inventaris VM internal.</p>
        </div>
      </div>
      <form className="form-grid vm-asset-form" onSubmit={submit}>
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
          <input
            autoComplete="off"
            defaultValue={asset?.operatingSystem ?? ""}
            maxLength={120}
            name="operating_system"
          />
        </label>
        <label className="field">
          Hypervisor
          <input
            autoComplete="off"
            defaultValue={asset?.hypervisor ?? ""}
            maxLength={120}
            name="hypervisor"
          />
        </label>
        <label className="field">
          Environment
          <input
            autoComplete="off"
            defaultValue={asset?.environment ?? ""}
            maxLength={80}
            name="environment"
          />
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
        {error ? (
          <p className="form-error vm-form-wide" role="alert">
            {error}
          </p>
        ) : null}
        <div className="form-actions vm-form-wide">
          {onCancel ? (
            <button
              className="action-button secondary"
              disabled={saving}
              onClick={onCancel}
              type="button"
            >
              Batal
            </button>
          ) : null}
          <button className="action-button" disabled={saving} type="submit">
            {saving ? "Menyimpan…" : asset ? "Simpan perubahan" : "Simpan VM"}
          </button>
        </div>
      </form>
    </section>
  );
}
