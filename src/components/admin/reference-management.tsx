"use client";

import { CtisTableView, type CtisTableViewMode } from "@/components/ui/ctis-table-view";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";

import { AdminTableToolbar, adminStatusFilters, compareAdminText, matchesAdminStatus, selectAdminTableRows, type AdminTableDirection } from "@/components/admin/admin-table-tools";

import { apiRequest } from "@/components/admin/sector-management";
import { CtisButton, CtisFormSection } from "@/components/ui/ctis-actions";
import { SectorBadge, getSectorTone } from "@/components/stakeholders/sector-badge";
import {
  referenceCategories, type ReferenceCategory,
} from "@/modules/reference/catalog";

type ReferenceRow = {
  id: string;
  category: string;
  code: string;
  label: string;
  description: string | null;
  isActive: boolean;
  usageCount: number;
  isProtected: boolean;
  sectorId: string | null;
};

// Reuse the same sector color palette used in the Sector master table.
// For non-sector choices, the neutral badge avoids implying a sector mapping.
function referenceBadgeTone(category: ReferenceCategory, sector: { code: string; name: string } | undefined) {
  return category === "industry_subsector" ? getSectorTone(sector?.code, sector?.name) : "neutral";
}

export function ReferenceManagement() {
  const [tableView, setTableView] = useState<CtisTableViewMode>("table");
  const [category, setCategory] = useState<ReferenceCategory>("organization_type");
  const [rows, setRows] = useState<ReferenceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [originalCode, setOriginalCode] = useState("");
  const [protectedCode, setProtectedCode] = useState(false);
  const [originalUsageCount, setOriginalUsageCount] = useState(0);
  const [label, setLabel] = useState("");
  const [description, setDescription] = useState("");
  const [subsectorSectorId, setSubsectorSectorId] = useState("");
  const [sectors, setSectors] = useState<Array<{ id: string; code: string; name: string }>>([]);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sort, setSort] = useState("label");
  const [direction, setDirection] = useState<AdminTableDirection>("asc");

  const sectorById = useMemo(() => new Map(sectors.map((sector) => [sector.id, sector])), [sectors]);

  const visibleRows = useMemo(() => selectAdminTableRows(rows, {
    search,
    searchText: (row) => [row.code, row.label, row.description ?? ""].join(" "),
    filter: statusFilter,
    matchesFilter: (row, filter) => matchesAdminStatus(row.isActive, filter),
    sort, direction,
    comparators: {
      code: (a, b) => compareAdminText(a.code, b.code),
      label: (a, b) => compareAdminText(a.label, b.label),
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
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/v1/stakeholders/sectors", { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("LOAD_SECTORS_FAILED");
        const result = await response.json() as { data: Array<{ id: string; code: string; name: string }> };
        if (!controller.signal.aborted) setSectors(result.data);
      }).catch(() => { /* Other master categories do not depend on sectors. */ });
    return () => controller.abort();
  }, []);

  function reset() {
    setEditing(null);
    setCreating(false);
    setCode("");
    setOriginalCode("");
    setProtectedCode(false);
    setOriginalUsageCount(0);
    setLabel("");
    setDescription("");
    setSubsectorSectorId("");
  }

  function startEditing(row: ReferenceRow) {
    reset();
    setEditing(row.id);
    setCode(row.code);
    setOriginalCode(row.code);
    setProtectedCode(row.isProtected);
    setOriginalUsageCount(row.usageCount);
    setLabel(row.label);
    setDescription(row.description ?? "");
    setSubsectorSectorId(row.sectorId ?? "");
    setFeedback("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const renamed = Boolean(editing && code !== originalCode);
    if (renamed) {
      if (protectedCode) {
        setError("Kode baku CTIS tidak boleh diubah. Nama dan deskripsinya tetap bisa diedit.");
        return;
      }
      if (!window.confirm(
        `Ubah kode teknis ${originalCode} menjadi ${code}?\n\n` +
        `${originalUsageCount} data terkait akan diperbarui otomatis dalam satu transaksi.\n` +
        "ID stakeholder, kegiatan, dan VM tetap sama; perubahan tercatat di Audit Log.",
      )) return;
    }
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      const common = {
        label, description: description || null,
        ...(category === "industry_subsector" ? { sector_id: subsectorSectorId } : {}),
      };
      if (editing) {
        await apiRequest("/api/v1/admin/reference-options/" + encodeURIComponent(editing), "PATCH", {
          ...common,
          ...(renamed ? { code, expected_code: originalCode, confirm_code_change: true } : {}),
        });
      } else {
        await apiRequest("/api/v1/admin/reference-options", "POST", {
          ...common, code, category,
        });
      }
      reset();
      setFeedback("Master data berhasil disimpan. Perubahan pilihan akan tersedia pada formulir baru.");
      await load();
    } catch (cause) {
      const errorCode = cause instanceof Error ? cause.message : "SAVE_FAILED";
      setError(errorCode === "INVALID_OWNERSHIP_CODE"
        ? "Kode kepemilikan tambahan harus OWN010 sampai OWN999; OWN001–OWN009 adalah kode baku."
        : errorCode === "REFERENCE_CODE_EXISTS"
          ? "Kode ini sudah ada pada kategori yang sama. Gunakan kode unik."
          : errorCode === "REFERENCE_CODE_CHANGED"
          ? "Kode sudah diubah oleh Administrator lain. Muat ulang daftar sebelum mengedit."
          : errorCode === "REFERENCE_DEFAULT_PROTECTED"
            ? "Kode sistem 'organization' tidak boleh diubah."
            : errorCode === "CONCURRENT_CHANGE"
              ? "Data sedang berubah pada proses lain. Muat ulang daftar lalu coba lagi."
              : errorCode);
    } finally {
      setBusy(false);
    }
  }

  async function remove(row: ReferenceRow) {
    if (busy || row.usageCount > 0 || row.isProtected) return;
    if (!window.confirm(
      `Hapus PERMANEN pilihan ${row.label} (${row.code}) dari kategori ini?\n\nTindakan tidak dapat dibatalkan. Data yang sudah menggunakan kode ini akan selalu dilindungi oleh server.`,
    )) return;

    setBusy(true); setError(""); setFeedback("");
    try {
      await apiRequest(
        "/api/v1/admin/reference-options/" + encodeURIComponent(row.id), "DELETE",
      );
      if (editing === row.id) reset();
      setFeedback(`Pilihan ${row.label} berhasil dihapus permanen dan tercatat di Audit Log.`);
      await load();
    } catch (cause) {
      const code = cause instanceof Error ? cause.message : "DELETE_FAILED";
      await load();
      setError(code === "REFERENCE_IN_USE"
        ? "Pilihan ini sudah digunakan dalam data operasional, sehingga tidak boleh dihapus. Gunakan Nonaktifkan."
        : code === "REFERENCE_DEFAULT_PROTECTED"
          ? "Kode baku CTIS dilindungi dan tidak dapat dihapus."
          : code);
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
          <p>Kelola jenis organisasi, kepemilikan, subsektor, kegiatan, serta referensi VM.</p>
        </div>
        <CtisButton intent={creating ? "neutral" : "save"}
          icon={creating ? "arrow-left" : "plus"}
          disabled={category === "organization_type"}
          onClick={() => {
            if (creating) reset();
            else { reset(); setCreating(true); }
          }}>
          {creating ? "Batal" : "Tambah Pilihan"}
        </CtisButton>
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
        <div>
          <p className="admin-hint">Kode teknis dapat diperbaiki melalui Edit. Jika sudah digunakan, sistem memperbarui data terkait secara aman. Nama adalah label yang tampil pada dropdown dan pilihan otomatis disusun A–Z.</p>
          {category === "ownership_type" ? (
            <p className="admin-hint">OWN001–OWN009 adalah kategori baku yang dilindungi. Untuk tambahan kategori kepemilikan, gunakan kode OWN010 sampai OWN999. Pilihan tambahan dapat diedit dan hanya dapat dihapus jika belum digunakan.</p>
          ) : null}
        </div>
      </div>
      {error ? <p className="form-error" role="alert">Kesalahan: {error}</p> : null}
      {feedback ? <p className="admin-feedback" role="status">{feedback}</p> : null}
      {creating || editing ? (
        <form className="form-grid admin-edit-form ctis-form-layout" onSubmit={(event) => void submit(event)}>
          <CtisFormSection title={editing ? "Edit pilihan formulir" : "Tambah pilihan formulir"}
            description="Perubahan kode referensi mengikuti validasi dan perlindungan relasi yang berlaku."
            icon="layers" />
          <p className="admin-reference-field-guide">Contoh: Kode <code>GOVERNMENT</code> disimpan pada database, sedangkan Nama <strong>Instansi Pemerintah</strong> ditampilkan kepada pengguna. Pilihan otomatis diurutkan berdasarkan Nama (A–Z).</p>
          <label className="field">
            Kode teknis (tersimpan di data)
            <input disabled={Boolean(editing) && protectedCode} maxLength={64} onChange={(event) =>
              setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ""))}
              placeholder={category === "ownership_type" ? "OWN010" : "CONTOH_KODE"}
              pattern={category === "ownership_type" && creating ? "OWN(0[1-9][0-9]|[1-9][0-9]{2})" : undefined}
              required value={code} />
            {editing ? (
              <small className="admin-code-edit-note">
                {protectedCode
                  ? "Kode baku CTIS dilindungi. Nama dan Deskripsi tetap dapat diubah."
                  : `Perubahan kode akan memperbarui ${originalUsageCount} data terkait. Konfirmasi diperlukan sebelum menyimpan.`}
              </small>
            ) : null}
          </label>
          <label className="field">
            Nama pilihan (ditampilkan ke pengguna)
            <input maxLength={160} onChange={(event) => setLabel(event.target.value)}
              required value={label} />
          </label>
          {category === "industry_subsector" ? (
            <label className="field">
              Sektor induk subsektor
              <select required value={subsectorSectorId} onChange={(event) => setSubsectorSectorId(event.target.value)}>
                <option value="">Pilih sektor</option>
                {sectors.map((sector) => <option key={sector.id} value={sector.id}>{sector.code} — {sector.name}</option>)}
              </select>
            </label>
          ) : null}
          <label className="field">
            Deskripsi
            <textarea maxLength={1000} onChange={(event) => setDescription(event.target.value)}
              value={description} />
          </label>
          <div className="form-actions">
            <CtisButton intent="neutral" icon="arrow-left" onClick={reset}>Batal</CtisButton>
            <CtisButton intent="save" icon="check-circle" busy={busy} type="submit">
              {busy ? "Menyimpan..." : "Simpan pilihan"}
            </CtisButton>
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
        <CtisTableView className="table-wrap admin-table-wrap" view={tableView} onViewChange={setTableView}>
          <table className={`data-table admin-table ctis-mobile-card-table admin-table-reference${category === "industry_subsector" ? " admin-table-reference-subsector" : ""}`}>
            <thead><tr>
              <th className="admin-row-number" scope="col">No.</th>
              <th scope="col">Kode</th>
              <th scope="col">Nama</th>
              {category === "industry_subsector" ? <th scope="col">Sektor</th> : null}
              <th scope="col">Digunakan</th>
              <th scope="col">Status</th>
              <th scope="col">Tindakan</th>
            </tr></thead>
            <tbody>
              {visibleRows.map((row, index) => (
                <tr key={row.id}>
                  <td className="admin-row-number" data-label="No.">{index + 1}</td>
                  <td data-label="Kode"><code>{row.code}</code></td>
                  <td data-label="Nama">
                    <span className={`sector-badge sector-badge-${referenceBadgeTone(category, sectorById.get(row.sectorId ?? ""))}`}>{row.label}</span>
                    {row.description ? <small className="admin-description">{row.description}</small> : null}
                  </td>
                  {category === "industry_subsector" ? (
                    <td data-label="Sektor">{row.sectorId && sectorById.has(row.sectorId)
                      ? <SectorBadge sector={sectorById.get(row.sectorId)} />
                      : "—"}</td>
                  ) : null}
                  <td data-label="Digunakan">{row.usageCount} data</td>
                  <td data-label="Status"><span className={row.isActive ? "admin-status admin-status-active" : "admin-status"}>{row.isActive ? "Aktif" : "Nonaktif"}</span></td>
                  <td className="admin-actions" data-label="Tindakan">
                    <CtisButton intent="edit" icon="pencil" disabled={busy}
                      onClick={() => startEditing(row)}>Edit</CtisButton>
                    <CtisButton intent={row.isActive ? "archive" : "save"}
                      icon={row.isActive ? "lock" : "check-circle"} disabled={busy}
                      onClick={() => void toggle(row)}>
                      {row.isActive ? "Nonaktifkan" : "Aktifkan"}
                    </CtisButton>
                    <CtisButton intent="danger" icon="trash" className="admin-delete-button"
                      aria-label={`Hapus pilihan ${row.code}`}
                      disabled={busy || row.usageCount > 0 || row.isProtected}
                      onClick={() => void remove(row)}
                      title={row.isProtected
                        ? "Kode default sistem tidak dapat dihapus"
                        : row.usageCount > 0
                          ? "Pilihan sudah digunakan dalam data operasional. Nonaktifkan saja."
                          : "Hapus pilihan secara permanen"}>
                      Hapus
                    </CtisButton>
                  </td>
                </tr>
              ))}
              {!visibleRows.length ? <tr><td className="admin-empty-state" colSpan={category === "industry_subsector" ? 7 : 6}>{rows.length ? "Tidak ada pilihan sesuai pencarian atau filter." : "Belum ada pilihan pada kategori ini."}</td></tr> : null}
            </tbody>
          </table>
        </CtisTableView>
      )}
      <p className="admin-hint">Hapus permanen hanya untuk pilihan yang belum digunakan. Kode baku SKT/ORG/OWN dilindungi; untuk pilihan yang digunakan, gunakan Nonaktifkan.</p>
    </section>
  );
}
