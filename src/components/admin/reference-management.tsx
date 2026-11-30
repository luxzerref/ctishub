"use client";

import { CtisTableView, type CtisTableViewMode } from "@/components/ui/ctis-table-view";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";

import { AdminTableToolbar, adminStatusFilters, compareAdminText, matchesAdminStatus, selectAdminTableRows, type AdminTableDirection } from "@/components/admin/admin-table-tools";

import { apiRequest } from "@/components/admin/sector-management";
import { AdminNoticeDialog } from "@/components/admin/admin-notice-dialog";
import { referenceDeleteBlocker, type SupervisorDependencies } from "@/modules/admin/master-data-delete";
import { CtisButton, CtisFormSection } from "@/components/ui/ctis-actions";
import { SectorBadge, getSectorTone } from "@/components/stakeholders/sector-badge";
import { MasterDataStyleFields, ImportAliasDetails } from "@/components/admin/master-data-style-fields";
import { resolveBadgeTone } from "@/modules/reference/master-data-style";
import { dashboardCtisVisual } from "@/components/dashboard/dashboard-category-visual";
import {
  referenceCategories, type ReferenceCategory,
} from "@/modules/reference/catalog";

type ReferenceRow = {
  id: string;
  category: string;
  code: string;
  label: string;
  description: string | null;
  importAlias?: string | null;
  badgeTone?: string | null;
  isActive: boolean;
  usageCount: number;
  supervisorUsage?: SupervisorDependencies;
  isProtected: boolean;
  sectorId: string | null;
  supervisorOptionId?: string | null;
  supervisorOption?: { label: string } | null;
};

// Reuse the same sector color palette used in the Sector master table.
// For non-sector choices, the neutral badge avoids implying a sector mapping.
function referenceBadgeTone(category: ReferenceCategory, sector: { code: string; name: string; badgeTone?: string | null } | undefined, row?: Pick<ReferenceRow, "code" | "badgeTone">) {
  const fallback = category === "industry_subsector" ? getSectorTone(sector?.code, sector?.name, sector?.badgeTone)
    : category === "ctis_label" ? dashboardCtisVisual(row?.code).tone : "neutral";
  return resolveBadgeTone(row?.badgeTone, fallback);
}

export function ReferenceManagement({ category = "organization_type" }: { category?: ReferenceCategory }) {
  const [tableView, setTableView] = useState<CtisTableViewMode>("table");
  const categoryLabel = referenceCategories.find(item => item.code === category)?.label ?? "Pilihan Formulir";
  const [rows, setRows] = useState<ReferenceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  const [description, setDescription] = useState("");
  const [alias, setAlias] = useState("");
  const [tone, setTone] = useState("");
  const [subsectorSectorId, setSubsectorSectorId] = useState("");
  const [supervisorId, setSupervisorId] = useState("");
  const [supervisorChoices, setSupervisorChoices] = useState<ReferenceRow[]>([]);
  const [supervisorsLoaded, setSupervisorsLoaded] = useState(false);
  const [sectors, setSectors] = useState<Array<{ id: string; code: string; name: string; badgeTone?: string | null }>>([]);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sort, setSort] = useState("label");
  const [direction, setDirection] = useState<AdminTableDirection>("asc");

  const sectorById = useMemo(() => new Map(sectors.map((sector) => [sector.id, sector])), [sectors]);

  const visibleRows = useMemo(() => selectAdminTableRows(rows, {
    search,
    searchText: (row) => [row.code, row.importAlias ?? "", row.label, row.description ?? ""].join(" "),
    filter: statusFilter,
    matchesFilter: (row, filter) => matchesAdminStatus(row.isActive, filter),
    sort, direction,
    comparators: {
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
    if (category !== "ctis_label") return;
    let cancelled = false;
    setSupervisorsLoaded(false);
    void apiRequest<ReferenceRow[]>("/api/v1/admin/reference-options?category=sector_supervisor")
      .then(data => { if (!cancelled) { setSupervisorChoices(data); setSupervisorsLoaded(true); } })
      .catch(() => { if (!cancelled) setError("Daftar Pembina Sektor gagal dimuat."); });
    return () => { cancelled = true; };
  }, [category]);
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/v1/stakeholders/sectors", { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("LOAD_SECTORS_FAILED");
        const result = await response.json() as { data: Array<{ id: string; code: string; name: string; badgeTone?: string | null }> };
        if (!controller.signal.aborted) setSectors(result.data);
      }).catch(() => { /* Other master categories do not depend on sectors. */ });
    return () => controller.abort();
  }, []);

  function reset() {
    setEditing(null);
    setCreating(false);
    setLabel("");
    setDescription("");
    setAlias("");
    setTone("");
    setSubsectorSectorId("");
    setSupervisorId("");
  }

  function startEditing(row: ReferenceRow) {
    reset();
    setEditing(row.id);
    setLabel(row.label);
    setDescription(row.description ?? "");
    setAlias(row.importAlias ?? "");
    setTone(row.badgeTone ?? "");
    setSubsectorSectorId(row.sectorId ?? "");
    setSupervisorId(row.supervisorOptionId ?? "");
    setFeedback("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || (category === "ctis_label" && !supervisorsLoaded)) return;
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      const common = {
        label, description: description || null, import_alias: alias.trim() || null, badge_tone: tone || null,
        ...(category === "industry_subsector" ? { sector_id: subsectorSectorId } : {}),
        ...(category === "ctis_label" ? { supervisor_id: supervisorId || null } : {}),
      };
      if (editing) {
        await apiRequest("/api/v1/admin/reference-options/" + encodeURIComponent(editing), "PATCH", {
          ...common,
        });
      } else {
        await apiRequest("/api/v1/admin/reference-options", "POST", {
          ...common, category,
        });
      }
      reset();
      setFeedback("Master data berhasil disimpan. Perubahan pilihan akan tersedia pada formulir baru.");
      await load();
    } catch (cause) {
      const errorCode = cause instanceof Error ? cause.message : "SAVE_FAILED";
      setError(errorCode === "ALREADY_EXISTS"
        ? "Alias impor atau identitas sudah digunakan. Alias historis tetap dicadangkan untuk pemiliknya."
        : errorCode === "INVALID_IMPORT_ALIAS" ? "Alias impor tidak valid. Gunakan huruf, angka dan garis bawah (2–64 karakter)."
        : errorCode === "INVALID_OWNERSHIP_CODE"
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
    if (busy) return;
    const blocker = referenceDeleteBlocker(row);
    if (blocker) {
      setFeedback("");
      setError(blocker);
      return;
    }
    if (!window.confirm(
      `Hapus PERMANEN pilihan ${row.label} dari kategori ini?\n\nTindakan tidak dapat dibatalkan. Server akan melindungi seluruh relasi stakeholder dan pilihan Master Data yang masih terhubung.`,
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
        ? "Pilihan ini masih memiliki relasi. Muat ulang dan periksa kolom Digunakan; pindahkan relasi atau gunakan Nonaktifkan."
        : code === "REFERENCE_DEFAULT_PROTECTED"
          ? "Pilihan baku CTIS dilindungi dan tidak dapat dihapus."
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
      {/* Master Data — Pilihan Formulir: the selected category determines the heading. */}
      <div className="panel-head">
        <div>
          <h2 id="master-reference-title">Master Data — {categoryLabel}</h2>
          <p>Kelola jenis organisasi, kepemilikan, subsektor, Pembina Sektor, Labeling CTIS, kegiatan, serta referensi VM.</p>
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
        <div>
          <p className="admin-hint">Pilihan pada formulir otomatis diurutkan berdasarkan Nama (A–Z). ID dibuat otomatis. Referensi impor lama masih dapat dilihat bila diperlukan.</p>
          {category === "ownership_type" ? (
            <p className="admin-hint">Kategori kepemilikan baku dilindungi. Pilihan tambahan dapat dibuat tanpa kode dan hanya dapat dihapus jika belum digunakan.</p>
          ) : null}
        </div>
      </div>
      <AdminNoticeDialog error={error} feedback={feedback}
        onDismiss={() => { setError(""); setFeedback(""); }} />
      {creating || editing ? (
        <form className="form-grid admin-edit-form ctis-form-layout" onSubmit={(event) => void submit(event)}>
          <CtisFormSection title={editing ? "Edit pilihan formulir" : "Tambah pilihan formulir"}
            description="Nama dan deskripsi dapat diubah tanpa mengganti identitas atau relasi data."
            icon="layers" />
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
          {category === "ctis_label" ? (
            <label className="field">
              Pembina Sektor (opsional)
              <select disabled={!supervisorsLoaded} value={supervisorId} onChange={event => setSupervisorId(event.target.value)}>
                <option value="">Tanpa Pembina Sektor</option>
                {supervisorChoices.filter(row => row.isActive || row.id === supervisorId).map(row =>
                  <option key={row.id} value={row.id}>{row.label}{row.isActive ? "" : " (nonaktif)"}</option>)}
              </select>
              <small>Label tetap dapat dipilih jika profil tidak memiliki Pembina. Relasi existing yang tidak kompatibel akan dilindungi.</small>
            </label>
          ) : null}
          <label className="field">
            Deskripsi
            <textarea maxLength={1000} onChange={(event) => setDescription(event.target.value)}
              value={description} />
          </label>
          <MasterDataStyleFields name={label} alias={alias} onAliasChange={setAlias} tone={tone} onToneChange={setTone}
            defaultTone={referenceBadgeTone(category, sectorById.get(subsectorSectorId), { code: rows.find(row => row.id === editing)?.code ?? "" })}
            code={rows.find(row => row.id === editing)?.code} />
          <div className="form-actions">
            <CtisButton intent="neutral" icon="arrow-left" onClick={reset}>Batal</CtisButton>
            <CtisButton intent="save" icon="check-circle" busy={busy} disabled={category === "ctis_label" && !supervisorsLoaded} type="submit">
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
                  <td data-label="Nama">
                    <span className={`sector-badge sector-badge-${referenceBadgeTone(category, sectorById.get(row.sectorId ?? ""), row)}`}>{row.label}</span>
                    {row.description ? <small className="admin-description">{row.description}</small> : null}
                    {category === "ctis_label" ? <small className="admin-description">Pembina: {row.supervisorOption?.label ?? "Tanpa Pembina"}</small> : null}
                    <ImportAliasDetails code={row.code} importAlias={row.importAlias} />
                  </td>
                  {category === "industry_subsector" ? (
                    <td data-label="Sektor">{row.sectorId && sectorById.has(row.sectorId)
                      ? <SectorBadge sector={sectorById.get(row.sectorId)} />
                      : "—"}</td>
                  ) : null}
                  <td data-label="Digunakan">{row.supervisorUsage ? (
                    <>{row.supervisorUsage.stakeholderSupervisors} stakeholder<small className="admin-description">{row.supervisorUsage.supervisedLabels} Labeling CTIS</small></>
                  ) : <>{row.usageCount} data</>}</td>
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
                      aria-label={`Hapus pilihan ${row.label}`}
                      disabled={busy}
                      onClick={() => void remove(row)}
                      title={referenceDeleteBlocker(row) ?? "Hapus pilihan secara permanen"}>
                      Hapus
                    </CtisButton>
                    {referenceDeleteBlocker(row) ? <small className="admin-description">{row.isProtected ? "Hapus terkunci: pilihan baku." : "Hapus terkunci: masih memiliki relasi."}</small> : null}
                  </td>
                </tr>
              ))}
              {!visibleRows.length ? <tr><td className="admin-empty-state" colSpan={category === "industry_subsector" ? 6 : 5}>{rows.length ? "Tidak ada pilihan sesuai pencarian atau filter." : "Belum ada pilihan pada kategori ini."}</td></tr> : null}
            </tbody>
          </table>
        </CtisTableView>
      )}
      <p className="admin-hint">Hapus permanen hanya untuk pilihan yang tidak memiliki relasi dan tidak dilindungi. Klik Hapus untuk melihat alasan bila terhalang; Nonaktifkan mempertahankan data lama.</p>
    </section>
  );
}
