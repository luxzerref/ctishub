"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

import { SESSION_INVALIDATED_EVENT } from "@/components/auth/session-lock";

type Sector = {
  id: string; code: string; name: string; description: string | null; isActive: boolean;
  _count: { stakeholders: number };
};

type ApiResult<T> = { data?: T; error?: { code?: string } };

async function apiRequest<T>(url: string, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(url, {
    method, cache: "no-store",
    ...(body === undefined ? {} : {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  });
  const result = await response.json().catch(() => null) as ApiResult<T> | null;
  if (response.status === 401) {
    window.dispatchEvent(new Event(SESSION_INVALIDATED_EVENT));
  }
  if (!response.ok || !result?.data) {
    throw new Error(result?.error?.code ?? "REQUEST_FAILED");
  }
  return result.data;
}

export function SectorManagement() {
  const [sectors, setSectors] = useState<Sector[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [saving, setSaving] = useState(false);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  const load = useCallback(async () => {
    try {
      const records = await apiRequest<Sector[]>("/api/v1/admin/sectors");
      setSectors(records);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "LOAD_FAILED");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  function resetForm() {
    setCreating(false); setEditing(null); setCode(""); setName(""); setDescription("");
  }

  function edit(sector: Sector) {
    setEditing(sector.id); setCreating(false);
    setCode(sector.code); setName(sector.name); setDescription(sector.description ?? "");
    setFeedback("");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true); setError(""); setFeedback("");
    try {
      if (editing) {
        await apiRequest("/api/v1/admin/sectors/" + encodeURIComponent(editing), "PATCH", {
          name, description: description || null,
        });
      } else {
        await apiRequest("/api/v1/admin/sectors", "POST", {
          code, name, description: description || null,
        });
      }
      resetForm();
      setFeedback("Data sektor berhasil disimpan.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "SAVE_FAILED");
    } finally {
      setSaving(false);
    }
  }

  async function toggle(sector: Sector) {
    const action = sector.isActive ? "menonaktifkan" : "mengaktifkan";
    if (!window.confirm("Yakin ingin " + action + " sektor " + sector.name + "? Data lama tetap tersimpan.")) return;
    setSaving(true); setError(""); setFeedback("");
    try {
      await apiRequest("/api/v1/admin/sectors/" + encodeURIComponent(sector.id), "PATCH", {
        is_active: !sector.isActive,
      });
      setFeedback("Status sektor berhasil diubah.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "SAVE_FAILED");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="sector-management-title" className="panel admin-panel">
      <div className="panel-head">
        <div>
          <h2 id="sector-management-title">Master Data — Sektor</h2>
          <p>Kelola kategori sektor tanpa mengubah source code. Kode sektor tidak bisa diubah setelah dibuat.</p>
        </div>
        <button className="action-button" onClick={() => {
          if (creating) resetForm();
          else { resetForm(); setCreating(true); }
        }} type="button">{creating ? "Batal" : "+ Tambah Sektor"}</button>
      </div>
      {error ? <p className="form-error" role="alert">Kesalahan: {error}</p> : null}
      {feedback ? <p className="admin-feedback" role="status">{feedback}</p> : null}
      {(creating || editing) ? (
        <form className="form-grid admin-edit-form" onSubmit={(event) => void save(event)}>
          <label className="field">Kode sektor
            <input disabled={Boolean(editing)} maxLength={64} onChange={(event) =>
              setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ""))} required value={code}
              placeholder="KESEHATAN" />
          </label>
          <label className="field">Nama sektor
            <input maxLength={160} onChange={(event) => setName(event.target.value)} required value={name}
              placeholder="Kesehatan" />
          </label>
          <label className="field">Deskripsi
            <textarea maxLength={1000} onChange={(event) => setDescription(event.target.value)} value={description} />
          </label>
          <div className="form-actions">
            <button className="action-button secondary" onClick={resetForm} type="button">Batal</button>
            <button className="action-button" disabled={saving} type="submit">
              {saving ? "Menyimpan..." : "Simpan sektor"}
            </button>
          </div>
        </form>
      ) : null}
      {loading ? <p>Memuat sektor...</p> : (
        <div className="table-wrap admin-table-wrap">
          <table className="data-table admin-table admin-table-sector">
            <thead><tr><th scope="col">Kode</th><th scope="col">Sektor</th><th scope="col">Digunakan</th>
              <th scope="col">Status</th><th scope="col">Tindakan</th></tr></thead>
            <tbody>
              {sectors.map((sector) => (
                <tr key={sector.id}>
                  <td><code>{sector.code}</code></td>
                  <td><strong>{sector.name}</strong><small className="admin-description">{sector.description}</small></td>
                  <td>{sector._count.stakeholders} stakeholder</td>
                  <td><span className={sector.isActive ? "admin-status admin-status-active" : "admin-status"}>{sector.isActive ? "Aktif" : "Nonaktif"}</span></td>
                  <td className="admin-actions">
                    <button className="action-button secondary" disabled={saving} onClick={() => edit(sector)} type="button">Edit</button>
                    <button className="action-button secondary" disabled={saving} onClick={() => void toggle(sector)} type="button">
                      {sector.isActive ? "Nonaktifkan" : "Aktifkan"}
                    </button>
                  </td>
                </tr>
              ))}
              {!sectors.length ? <tr><td className="admin-empty-state" colSpan={5}>Belum ada sektor terdaftar.</td></tr> : null}
            </tbody>
          </table>
        </div>
      )}
      <p className="admin-hint">Menonaktifkan sektor menyembunyikannya dari pilihan baru tanpa menghapus relasi stakeholder yang sudah ada.</p>
    </section>
  );
}

export { apiRequest };
