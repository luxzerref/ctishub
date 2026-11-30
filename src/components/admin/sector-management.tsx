"use client";

import { CtisTableView, type CtisTableViewMode } from "@/components/ui/ctis-table-view";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";

import { AdminTableToolbar, adminStatusFilters, compareAdminText, matchesAdminStatus, selectAdminTableRows, type AdminTableDirection } from "@/components/admin/admin-table-tools";
import { CtisButton, CtisFormSection } from "@/components/ui/ctis-actions";
import { SectorBadge, getSectorTone } from "@/components/stakeholders/sector-badge";
import { MasterDataStyleFields, ImportAliasDetails } from "@/components/admin/master-data-style-fields";
import { AdminNoticeDialog } from "@/components/admin/admin-notice-dialog";
import { sectorDeleteBlocker, type SectorDependencies } from "@/modules/admin/master-data-delete";

import { SESSION_INVALIDATED_EVENT } from "@/components/auth/session-lock";

type Sector = {
  id: string; code: string; name: string; description: string | null; isActive: boolean;
  _count: SectorDependencies;
  importAlias?: string | null;
  badgeTone?: string | null;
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
  const [tableView, setTableView] = useState<CtisTableViewMode>("table");
  const [sectors, setSectors] = useState<Sector[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [saving, setSaving] = useState(false);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [alias, setAlias] = useState("");
  const [tone, setTone] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sort, setSort] = useState("name");
  const [direction, setDirection] = useState<AdminTableDirection>("asc");

  const visibleSectors = useMemo(() => selectAdminTableRows(sectors, {
    search,
    searchText: (sector) => [sector.code, sector.importAlias ?? "", sector.name, sector.description ?? ""].join(" "),
    filter: statusFilter,
    matchesFilter: (sector, filter) => matchesAdminStatus(sector.isActive, filter),
    sort,
    direction,
    comparators: {
      name: (a, b) => compareAdminText(a.name, b.name),
      used: (a, b) => a._count.stakeholders - b._count.stakeholders,
      status: (a, b) => Number(a.isActive) - Number(b.isActive),
    },
  }), [sectors, search, statusFilter, sort, direction]);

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
    setCreating(false); setEditing(null); setName(""); setDescription(""); setAlias(""); setTone("");
  }

  function edit(sector: Sector) {
    setEditing(sector.id); setCreating(false);
    setName(sector.name); setDescription(sector.description ?? "");
    setAlias(sector.importAlias ?? ""); setTone(sector.badgeTone ?? "");
    setFeedback("");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true); setError(""); setFeedback("");
    try {
      if (editing) {
        await apiRequest("/api/v1/admin/sectors/" + encodeURIComponent(editing), "PATCH", {
          name, description: description || null, import_alias: alias.trim() || null, badge_tone: tone || null,
        });
      } else {
        await apiRequest("/api/v1/admin/sectors", "POST", {
          name, description: description || null, import_alias: alias.trim() || null, badge_tone: tone || null,
        });
      }
      resetForm();
      setFeedback("Data sektor berhasil disimpan.");
      await load();
    } catch (cause) {
      const errorCode = cause instanceof Error ? cause.message : "SAVE_FAILED";
      setError(errorCode === "ALREADY_EXISTS"
        ? "Alias impor atau identitas sudah digunakan. Pilih alias unik; alias historis tidak dapat diambil oleh record lain."
        : errorCode === "INVALID_IMPORT_ALIAS" ? "Alias impor tidak valid. Gunakan huruf, angka dan garis bawah (2–64 karakter)."
        : errorCode === "SECTOR_CODE_EXISTS"
        ? "Kode sektor sudah digunakan sektor lain. Pilih kode unik."
        : errorCode === "SECTOR_CODE_CHANGED"
          ? "Kode sektor berubah dari sesi lain. Muat ulang tabel sebelum mengedit."
          : errorCode);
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

  async function remove(sector: Sector) {
    if (saving) return;
    const blocker = sectorDeleteBlocker(sector._count);
    if (blocker) {
      setFeedback("");
      setError(blocker);
      return;
    }
    if (!window.confirm(
      `Hapus PERMANEN sektor ${sector.name}?\n\nTindakan ini tidak dapat dibatalkan. Server akan menolak penghapusan apabila masih ada stakeholder atau subsektor yang terhubung.`,
    )) return;

    setSaving(true); setError(""); setFeedback("");
    try {
      await apiRequest("/api/v1/admin/sectors/" + encodeURIComponent(sector.id), "DELETE");
      if (editing === sector.id) resetForm();
      setFeedback(`Sektor ${sector.name} berhasil dihapus permanen. Audit Log telah diperbarui.`);
      await load();
    } catch (cause) {
      const code = cause instanceof Error ? cause.message : "DELETE_FAILED";
      await load();
      setError(code === "SECTOR_SUBSECTOR_IN_USE"
        ? "Sektor masih menjadi induk subsektor. Pindahkan subsektor ke sektor yang sesuai atau hapus subsektor yang tidak digunakan terlebih dahulu."
        : code === "SECTOR_IN_USE"
          ? "Sektor masih memiliki relasi dan tidak dapat dihapus. Pindahkan relasi atau gunakan Nonaktifkan."
          : code);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="sector-management-title" className="panel admin-panel">
      <div className="panel-head">
        <div>
          <h2 id="sector-management-title">Master Data — Sektor</h2>
          <p>Kelola nama dan status sektor. Relasi stakeholder dan subsektor menggunakan ID tetap sehingga aman saat nama berubah.</p>
        </div>
        <CtisButton intent={creating ? "neutral" : "save"} icon={creating ? "arrow-left" : "plus"}
          onClick={() => {
            if (creating) resetForm();
            else { resetForm(); setCreating(true); }
          }}>
          {creating ? "Batal" : "Tambah Sektor"}
        </CtisButton>
      </div>
      <AdminNoticeDialog error={error} feedback={feedback}
        onDismiss={() => { setError(""); setFeedback(""); }} />
      {(creating || editing) ? (
        <form className="form-grid admin-edit-form ctis-form-layout" onSubmit={(event) => void save(event)}>
          <CtisFormSection title={editing ? "Edit sektor IIV" : "Tambah sektor IIV"}
            description="Identitas sektor dibuat otomatis; relasi stakeholder tetap dilindungi."
            icon="layers" />
          <label className="field">Nama sektor
            <input maxLength={160} onChange={(event) => setName(event.target.value)} required value={name}
              placeholder="Kesehatan" />
          </label>
          <label className="field">Deskripsi
            <textarea maxLength={1000} onChange={(event) => setDescription(event.target.value)} value={description} />
          </label>
          <MasterDataStyleFields name={name} alias={alias} onAliasChange={setAlias} tone={tone} onToneChange={setTone}
            defaultTone={getSectorTone(sectors.find(row => row.id === editing)?.code, name)} code={sectors.find(row => row.id === editing)?.code} />
          <div className="form-actions">
            <CtisButton intent="neutral" icon="arrow-left" onClick={resetForm}>Batal</CtisButton>
            <CtisButton intent="save" icon="check-circle" busy={saving} type="submit">
              {saving ? "Menyimpan..." : "Simpan sektor"}
            </CtisButton>
          </div>
        </form>
      ) : null}
      {!loading ? (
        <AdminTableToolbar
          title="sektor"
          search={search}
          onSearch={setSearch}
          filter={statusFilter}
          onFilter={setStatusFilter}
          filters={adminStatusFilters}
          sort={sort}
          onSort={setSort}
          sorts={[
            { value: "name", label: "Nama sektor" },
            { value: "used", label: "Jumlah stakeholder" },
            { value: "status", label: "Status" },
          ]}
          direction={direction}
          onDirection={setDirection}
          total={sectors.length}
          visible={visibleSectors.length}
        />
      ) : null}
      {loading ? <p>Memuat sektor...</p> : (
        <CtisTableView className="table-wrap admin-table-wrap" view={tableView} onViewChange={setTableView}>
          <table className="data-table admin-table admin-table-sector ctis-mobile-card-table">
            <thead><tr><th className="admin-row-number" scope="col">No.</th><th scope="col">Sektor</th><th scope="col">Digunakan</th>
              <th scope="col">Status</th><th scope="col">Tindakan</th></tr></thead>
            <tbody>
              {visibleSectors.map((sector, index) => (
                <tr key={sector.id}>
                  <td className="admin-row-number" data-label="No.">{index + 1}</td>
                  <td data-label="Sektor"><SectorBadge sector={sector} /><small className="admin-description">{sector.description}</small><ImportAliasDetails code={sector.code} importAlias={sector.importAlias} /></td>
                  <td data-label="Digunakan">{sector._count.stakeholders} stakeholder<small className="admin-description">{sector._count.subsectorOptions} subsektor</small></td>
                  <td data-label="Status"><span className={sector.isActive ? "admin-status admin-status-active" : "admin-status"}>{sector.isActive ? "Aktif" : "Nonaktif"}</span></td>
                  <td className="admin-actions" data-label="Tindakan">
                    <CtisButton intent="edit" icon="pencil" disabled={saving} onClick={() => edit(sector)}>Edit</CtisButton>
                    <CtisButton intent={sector.isActive ? "archive" : "save"}
                      icon={sector.isActive ? "lock" : "check-circle"}
                      disabled={saving} onClick={() => void toggle(sector)}>
                      {sector.isActive ? "Nonaktifkan" : "Aktifkan"}
                    </CtisButton>
                    <CtisButton intent="danger" icon="trash" className="admin-delete-button"
                      aria-label={`Hapus sektor ${sector.name}`}
                      disabled={saving}
                      onClick={() => void remove(sector)}
                      title={sectorDeleteBlocker(sector._count) ?? "Hapus sektor secara permanen"}>
                      Hapus
                    </CtisButton>
                    {sectorDeleteBlocker(sector._count) ? <small className="admin-description">Hapus terkunci: masih memiliki relasi.</small> : null}
                  </td>
                </tr>
              ))}
              {!visibleSectors.length ? <tr><td className="admin-empty-state" colSpan={5}>{sectors.length ? "Tidak ada sektor sesuai pencarian atau filter." : "Belum ada sektor terdaftar."}</td></tr> : null}
            </tbody>
          </table>
        </CtisTableView>
      )}
      <p className="admin-hint">Hapus permanen tersedia untuk sektor tanpa stakeholder maupun subsektor yang terhubung. Klik Hapus untuk melihat alasan bila masih ada relasi. Nonaktifkan mempertahankan data lama.</p>
    </section>
  );
}

export { apiRequest };
