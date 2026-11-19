"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";

import { AdminTableToolbar, adminStatusFilters, compareAdminText, matchesAdminStatus, selectAdminTableRows, type AdminTableDirection } from "@/components/admin/admin-table-tools";

import { apiRequest } from "@/components/admin/sector-management";
import {
  referenceCategories, type ReferenceCategory,
} from "@/modules/reference/catalog";

type ReferenceRow = {
  id: string;
  category: string;
  code: string;
  label: string;
  description: string | null;
  sortOrder: number;
  isActive: boolean;
};

export function ReferenceManagement() {
  const [category, setCategory] = useState<ReferenceCategory>("organization_type");
  const [rows, setRows] = useState<ReferenceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [label, setLabel] = useState("");
  const [description, setDescription] = useState("");
  const [sortOrder, setSortOrder] = useState("0");
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sort, setSort] = useState("order");
  const [direction, setDirection] = useState<AdminTableDirection>("asc");

  const visibleRows = useMemo(() => selectAdminTableRows(rows, {
    search,
    searchText: (row) => [row.code, row.label, row.description ?? ""].join(" "),
    filter: statusFilter,
    matchesFilter: (row, filter) => matchesAdminStatus(row.isActive, filter),
    sort, direction,
    comparators: {
      code: (a, b) => compareAdminText(a.code, b.code),
      label: (a, b) => compareAdminText(a.label, b.label),
      order: (a, b) => a.sortOrder - b.sortOrder || compareAdminText(a.label, b.label),
      status: (a, b) => Number(a.isActive) - Number(b.isActive),
    },
  }), [rows, search, statusFilter, sort, direction]);


  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await apiRequest<ReferenceRow[]>(
        "/api/v1/admin/reference-options?category=" + encodeURIComponent(category),
      ));
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "LOAD_FAILED");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [category]);

  useEffect(() => { void load(); }, [load]);

  function reset() {
    setEditing(null);
    setCreating(false);
    setCode("");
    setLabel("");
    setDescription("");
    setSortOrder("0");
  }

  function startEditing(row: ReferenceRow) {
    reset();
    setEditing(row.id);
    setCode(row.code);
    setLabel(row.label);
    setDescription(row.description ?? "");
    setSortOrder(String(row.sortOrder));
    setFeedback("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      const common = {
        label, description: description || null, sort_order: Number(sortOrder),
      };
      if (editing) {
        await apiRequest("/api/v1/admin/reference-options/" + encodeURIComponent(editing), "PATCH", common);
      } else {
        await apiRequest("/api/v1/admin/reference-options", "POST", {
          ...common, code, category,
        });
      }
      reset();
      setFeedback("Master data berhasil disimpan. Perubahan pilihan akan tersedia pada formulir baru.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "SAVE_FAILED");
    } finally {
      setBusy(false);
    }
  }

  async function toggle(row: ReferenceRow) {
    if (busy || !window.confirm(
      (row.isActive ? "Nonaktifkan" : "Aktifkan") + " pilihan " + row.label +
      "? Data yang sudah menggunakan kode ini tetap dipertahankan.",
    )) return;
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      await apiRequest("/api/v1/admin/reference-options/" + encodeURIComponent(row.id), "PATCH", {
        is_active: !row.isActive,
      });
      setFeedback("Status pilihan berhasil diubah.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "SAVE_FAILED");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="master-reference-title" className="panel admin-panel">
      <div className="panel-head">
        <div>
          <h2 id="master-reference-title">Master Data — Pilihan Formulir</h2>
          <p>Kelola daftar jenis organisasi, kegiatan, lingkungan VM, OS, dan hypervisor.</p>
        </div>
        <button className="action-button" onClick={() => {
          if (creating) reset();
          else { reset(); setCreating(true); }
        }} type="button">{creating ? "Batal" : "+ Tambah Pilihan"}</button>
      </div>
      <div className="admin-reference-filter">
        <label className="field">
          Kategori master data
          <select onChange={(event) => {
            reset();
            setCategory(event.target.value as ReferenceCategory);
            setFeedback("");
          }} value={category}>
            {referenceCategories.map((item) => (
              <option key={item.code} value={item.code}>{item.label}</option>
            ))}
          </select>
        </label>
        <p className="admin-hint">Kode unik dan tetap. Ubah label sewaktu-waktu; nonaktifkan alih-alih menghapus data lama.</p>
      </div>
      {error ? <p className="form-error" role="alert">Kesalahan: {error}</p> : null}
      {feedback ? <p className="admin-feedback" role="status">{feedback}</p> : null}
      {creating || editing ? (
        <form className="form-grid admin-edit-form" onSubmit={(event) => void submit(event)}>
          <label className="field">
            Kode referensi
            <input disabled={Boolean(editing)} maxLength={64} onChange={(event) =>
              setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ""))}
              placeholder="CONTOH_KODE" required value={code} />
          </label>
          <label className="field">
            Nama pilihan
            <input maxLength={160} onChange={(event) => setLabel(event.target.value)}
              required value={label} />
          </label>
          <label className="field">
            Urutan
            <input max={10000} min={0} onChange={(event) => setSortOrder(event.target.value)}
              required type="number" value={sortOrder} />
          </label>
          <label className="field">
            Deskripsi
            <textarea maxLength={1000} onChange={(event) => setDescription(event.target.value)}
              value={description} />
          </label>
          <div className="form-actions">
            <button className="action-button secondary" onClick={reset} type="button">Batal</button>
            <button className="action-button" disabled={busy} type="submit">
              {busy ? "Menyimpan..." : "Simpan pilihan"}
            </button>
          </div>
        </form>
      ) : null}
      {!loading ? (
        <AdminTableToolbar
          title="pilihan formulir"
          search={search}
          onSearch={setSearch}
          filter={statusFilter}
          onFilter={setStatusFilter}
          filters={adminStatusFilters}
          sort={sort}
          onSort={setSort}
          sorts={[
            { value: "order", label: "Urutan" },
            { value: "label", label: "Nama" },
            { value: "code", label: "Kode" },
            { value: "status", label: "Status" },
          ]}
          direction={direction}
          onDirection={setDirection}
          total={rows.length}
          visible={visibleRows.length}
        />
      ) : null}
      {loading ? <p>Memuat pilihan...</p> : (
        <div className="table-wrap admin-table-wrap">
          <table className="data-table admin-table admin-table-reference">
            <thead><tr>
              <th scope="col">Kode</th><th scope="col">Nama</th>
              <th scope="col">Urutan</th><th scope="col">Status</th><th scope="col">Tindakan</th>
            </tr></thead>
            <tbody>
              {visibleRows.map((row) => (
                <tr key={row.id}>
                  <td><code>{row.code}</code></td>
                  <td><strong>{row.label}</strong>
                    {row.description ? <small className="admin-description">{row.description}</small> : null}
                  </td>
                  <td>{row.sortOrder}</td>
                  <td><span className={row.isActive ? "admin-status admin-status-active" : "admin-status"}>{row.isActive ? "Aktif" : "Nonaktif"}</span></td>
                  <td className="admin-actions">
                    <button className="action-button secondary" disabled={busy}
                      onClick={() => startEditing(row)} type="button">Edit</button>
                    <button className="action-button secondary" disabled={busy}
                      onClick={() => void toggle(row)} type="button">
                      {row.isActive ? "Nonaktifkan" : "Aktifkan"}
                    </button>
                  </td>
                </tr>
              ))}
              {!visibleRows.length ? <tr><td className="admin-empty-state" colSpan={5}>{rows.length ? "Tidak ada pilihan sesuai pencarian atau filter." : "Belum ada pilihan pada kategori ini."}</td></tr> : null}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
