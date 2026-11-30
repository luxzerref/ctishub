"use client";

import { CtisTableView, type CtisTableViewMode } from "@/components/ui/ctis-table-view";

import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { CtisButton } from "@/components/ui/ctis-actions";
import { getStakeholderDisplayParts } from "@/modules/stakeholders/display";
import { stakeholderYearDisplay } from "@/modules/stakeholders/year";
import { MasterDataBadge } from "@/components/stakeholders/master-data-badge";
import { dashboardCtisVisual } from "@/components/dashboard/dashboard-category-visual";
import { classificationName } from "@/modules/stakeholders/managed-classification";
import { StakeholderAvatar } from "@/components/stakeholders/stakeholder-avatar";
import { SectorBadge, getSectorTone } from "@/components/stakeholders/sector-badge";
import { useCallback, useEffect, useState } from "react";
import { useReferenceOptions } from "@/components/ui/reference-select";
import { displayReferenceValue } from "@/modules/reference/catalog";

import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingState } from "@/components/ui/loading-state";
import { StakeholderCreateForm } from "@/components/stakeholders/stakeholder-create-form";
import { StakeholderImportForm } from "@/components/stakeholders/stakeholder-import-form";
import { StakeholderBulkUpdateForm } from "@/components/stakeholders/stakeholder-bulk-update-form";
import { stakeholderStatuses, unassignedSectorFilter } from "@/modules/stakeholders/contract";
import type { CreatedStakeholderNotice } from "@/modules/stakeholders/creation-notice";
import type {
  NdaStatusFilter,
  StakeholderListResult,
  StakeholderSortField,
  StakeholderStatusFilter,
} from "@/modules/stakeholders/read";

type SectorResponse = { data: Array<{ id: string; code: string; name: string }> };

const pageSizeOptions = [20, 50, 100] as const;
type StakeholderPageSize = (typeof pageSizeOptions)[number];

function StakeholderNameCell({ id, name, legalName, logoUrl }: { id: string; name: string; legalName: string | null; logoUrl?: string | null }) {
  const parts = getStakeholderDisplayParts(name, legalName);
  return (
    <div className="stakeholder-name-cell">
      <StakeholderAvatar name={name} logoUrl={logoUrl} />
      <Link className="stakeholder-name-link" href={`/stakeholders/${encodeURIComponent(id)}`}>
        <strong>{parts.alias}</strong>
        {parts.officialName ? <small>{parts.officialName}</small> : null}
      </Link>
    </div>
  );
}
const selectableColumns = [
  { id: "sector", label: "Sektor" },
  { id: "organization", label: "Jenis organisasi" },
  { id: "ownership", label: "Kepemilikan" },
  { id: "subsector", label: "Subsektor" },
  { id: "supervisor", label: "Pembina Sektor" },
  { id: "ctis_label", label: "Labeling CTIS" },
  { id: "pic", label: "PIC" },
  { id: "whitelist", label: "Aset Whitelist" },
  { id: "submitted", label: "Tahun pengajuan" },
  { id: "implemented", label: "Tahun mulai implementasi" },
  { id: "status", label: "Status" },
] as const;
type SelectableColumn = (typeof selectableColumns)[number]["id"];
// Keep the initial table compact; other columns remain available in "Kolom".
const defaultVisibleColumns: readonly SelectableColumn[] = [
  "sector", "organization", "implemented", "status",
];
const statusLabels: Record<StakeholderStatusFilter, string> = {
  active: "Aktif",
  expired: "Kadaluwarsa",
  in_progress: "Proses",
  queued: "Antrian",
  interested: "Minat",
};
const ndaLabels: Record<NdaStatusFilter, string> = {
  active: "Aktif",
  expired: "Kadaluwarsa",
  missing: "Belum ada",
  pending: "Proses",
};

export function StakeholderList({
  canCreate = false,
  canArchive = false,
  canRestore = false,
  canImport = false,
  canBulkUpdate = false,
  initialSectorId = "",
  initialStatus = "",
}: {
  canCreate?: boolean;
  canArchive?: boolean;
  canRestore?: boolean;
  canImport?: boolean;
  canBulkUpdate?: boolean;
  initialSectorId?: string;
  initialStatus?: StakeholderStatusFilter | "";
}) {
  const [tableView, setTableView] = useState<CtisTableViewMode>("table");
  const [result, setResult] = useState<StakeholderListResult | null>(null);
  const [sectors, setSectors] = useState<SectorResponse["data"]>([]);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [sectorId, setSectorId] = useState(initialSectorId);
  const [status, setStatus] = useState(initialStatus);
  const [organizationType, setOrganizationType] = useState("");
  const [ownershipType, setOwnershipType] = useState("");
  const [industrySubsector, setIndustrySubsector] = useState("");
  const { options: organizationTypes } = useReferenceOptions("organization_type");
  const { options: supervisors } = useReferenceOptions("sector_supervisor", undefined, true);
  const { options: ctisLabels } = useReferenceOptions("ctis_label", undefined, true);
  const { options: ownershipTypes } = useReferenceOptions("ownership_type");
  const { options: subsectorTypes } = useReferenceOptions("industry_subsector", sectorId);
  const [ndaStatus, setNdaStatus] = useState("");
  // Default to the registered stakeholder code order (e.g. SH0001, SH0002).
  const [sort, setSort] = useState<StakeholderSortField>("name");
  const [order, setOrder] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<StakeholderPageSize>(20);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);
  const [sectorsExpanded, setSectorsExpanded] = useState(true);
  const [createdStakeholder, setCreatedStakeholder] = useState<CreatedStakeholderNotice | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [mutatingId, setMutatingId] = useState<string | null>(null);
  const [mutationError, setMutationError] = useState("");
  const [visibleColumns, setVisibleColumns] = useState<ReadonlySet<SelectableColumn>>(
    () => new Set(defaultVisibleColumns),
  );
  const toggleColumn = (id: SelectableColumn) => {
    setVisibleColumns((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const load = useCallback(async (signal: AbortSignal) => {
    setLoading(true);
    setError(false);
    try {
      const query = new URLSearchParams({
        page: String(page),
        page_size: String(pageSize),
        sort,
        order,
      });
      if (search) query.set("search", search);
      if (sectorId) query.set("sector_id", sectorId);
      if (status) query.set("stakeholder_status", status);
      if (organizationType) query.set("stakeholder_type", organizationType);
      if (ownershipType) query.set("ownership_type", ownershipType);
      if (industrySubsector) query.set("industry_subsector", industrySubsector);
      if (ndaStatus) query.set("nda_status", ndaStatus);
      if (includeArchived) query.set("include_archived", "true");

      const [stakeholderResponse, sectorResponse] = await Promise.all([
        fetch(`/api/v1/stakeholders?${query.toString()}`, { signal, cache: "no-store" }),
        fetch("/api/v1/stakeholders/sectors", { signal, cache: "no-store" }),
      ]);
      if (!stakeholderResponse.ok || !sectorResponse.ok) throw new Error("Stakeholder data request failed.");

      const [stakeholders, sectorData] = await Promise.all([
        stakeholderResponse.json() as Promise<StakeholderListResult>,
        sectorResponse.json() as Promise<SectorResponse>,
      ]);
      if (!signal.aborted) {
        setResult(stakeholders);
        setSectors(sectorData.data);
      }
    } catch {
      if (!signal.aborted) setError(true);
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, [includeArchived, ndaStatus, order, page, pageSize, search, sectorId, sort, status, organizationType, ownershipType, industrySubsector]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load, retry]);

  const totalPages = result ? Math.max(1, Math.ceil(result.meta.total / pageSize)) : 1;
  const setSortField = (field: StakeholderSortField) => {
    if (sort === field) setOrder((current) => (current === "asc" ? "desc" : "asc"));
    else {
      setSort(field);
      setOrder("asc");
    }
    setPage(1);
  };
  const resetFilters = () => {
    setSearchInput("");
    setSearch("");
    setSectorId("");
    setStatus("");
    setOrganizationType("");
    setOwnershipType("");
    setIndustrySubsector("");
    setNdaStatus("");
    setIncludeArchived(false);
    setSort("name");
    setOrder("asc");
    setPage(1);
  };
  const hasFilters = Boolean(searchInput || sectorId || status || ndaStatus || organizationType || ownershipType || industrySubsector || includeArchived);
  const count = (key: StakeholderStatusFilter) => result?.summary.status_counts[key] ?? 0;
  const ndaReminders = result?.access.nda ? result.summary.nda_reminders : null;
  const sectorTotal = Math.max(1, result?.summary.sectors.reduce((sum, sector) => sum + sector.count, 0) ?? 0);
  const paginationPages = Array.from(new Set([
    1, Math.max(1, page - 1), page, Math.min(totalPages, page + 1), totalPages,
  ])).sort((a, b) => a - b);

  async function changeArchiveState(id: string, archived: boolean) {
    const confirmation = archived
      ? "Arsipkan stakeholder ini? Data tidak akan dihapus."
      : "Pulihkan stakeholder ini dari arsip?";
    if (!window.confirm(confirmation)) return;
    setMutatingId(id);
    setMutationError("");
    try {
      const response = await fetch(`/api/v1/stakeholders/${encodeURIComponent(id)}/archive`, {
        method: archived ? "POST" : "DELETE",
      });
      if (!response.ok) {
        setMutationError(response.status === 403
          ? "Akun Anda belum memiliki akses untuk mengubah status arsip."
          : "Status arsip belum berhasil diubah.");
        return;
      }
      setRetry((current) => current + 1);
    } catch {
      setMutationError("Layanan tidak dapat dijangkau. Coba kembali.");
    } finally {
      setMutatingId(null);
    }
  }

  return (
    <>
      {canCreate || canImport || canBulkUpdate ? (
        <div className="stakeholder-create-action">
          {canCreate ? (
            <CtisButton intent={createOpen ? "neutral" : "save"}
              icon={createOpen ? "arrow-left" : "plus"}
              aria-expanded={createOpen}
              onClick={() => {
                setCreatedStakeholder(null);
                setCreateOpen((current) => !current);
              }}>
              {createOpen ? "Tutup form" : "Tambah Stakeholder"}
            </CtisButton>
          ) : null}
          {canImport ? (
            <CtisButton intent={importOpen ? "neutral" : "import"}
              icon={importOpen ? "arrow-left" : "upload"}
              aria-expanded={importOpen}
              onClick={() => setImportOpen((current) => !current)}>
              {importOpen ? "Tutup import" : "Import CSV/XLSX"}
            </CtisButton>
          ) : null}
          {canBulkUpdate ? (
            <CtisButton intent={bulkOpen ? "neutral" : "edit"}
              icon={bulkOpen ? "arrow-left" : "file"}
              aria-expanded={bulkOpen}
              onClick={() => setBulkOpen((value) => !value)}>
              {bulkOpen ? "Tutup Update Massal" : "Update Massal XLSX"}
            </CtisButton>
          ) : null}
        </div>
      ) : null}
      {createOpen ? (
        <StakeholderCreateForm
          onCancel={() => setCreateOpen(false)}
          onCreated={(created) => {
            setCreateOpen(false);
            setCreatedStakeholder(created);
            setRetry((current) => current + 1);
          }}
          sectors={sectors}
        />
      ) : null}
      {createdStakeholder ? (
        <div aria-label="Konfirmasi pembuatan stakeholder" className="stakeholder-create-confirmation" role="status">
          <strong>Stakeholder berhasil dibuat: {createdStakeholder.name}.</strong>
          {createdStakeholder.id ? (
            <Link href={`/stakeholders/${encodeURIComponent(createdStakeholder.id)}`}>
              Lihat Profil
            </Link>
          ) : (
            <span>Profil tersedia melalui daftar Stakeholder.</span>
          )}
          <button
            aria-label="Tutup pemberitahuan stakeholder berhasil dibuat"
            className="tiny-button"
            onClick={() => setCreatedStakeholder(null)}
            type="button"
          >
            Tutup
          </button>
        </div>
      ) : null}
      {importOpen && canImport ? (
        <StakeholderImportForm onImported={() => setRetry((current) => current + 1)} />
      ) : null}
      {bulkOpen && canBulkUpdate ? (
        <StakeholderBulkUpdateForm onUpdated={() => setRetry((current) => current + 1)} />
      ) : null}
      {result ? (
        <section aria-label="Ringkasan stakeholder" className="stakeholder-summary">
          <article className="stakeholder-total-card">
            <span className="stakeholder-summary-eyebrow">DIREKTORI CTIS</span>
            <h2>Jumlah Stakeholder</h2>
            <strong>{result.summary.total}</strong>
            <span aria-hidden="true" className="stakeholder-total-icon"><Icon name="building" /></span>
            <span>entitas terdaftar</span>
          </article>
          <div aria-label="Jumlah berdasarkan status" className="stakeholder-status-cards">
            {(["active", "expired", "in_progress", "queued"] as const).map((key) => (
              <article className={`stakeholder-mini-card stakeholder-status-${key}`} key={key}>
                <span>{statusLabels[key]}</span>
                <strong>{count(key)}</strong>
              </article>
            ))}
          </div>
          <section aria-labelledby="stakeholder-sector-chart-title" className="panel stakeholder-sector-chart">
            <div className="panel-head">
              <h2 id="stakeholder-sector-chart-title">Distribusi Sektor</h2>
              <button
                aria-controls="stakeholder-sector-bars"
                aria-expanded={sectorsExpanded}
                aria-label={sectorsExpanded ? "Tutup distribusi sektor" : "Buka distribusi sektor"}
                className="stakeholder-sector-toggle"
                onClick={() => setSectorsExpanded((current) => !current)}
                title={sectorsExpanded ? "Tutup" : "Perluas"}
                type="button"
              >
                <Icon name="chevron-down" />
              </button>
            </div>
            <div className="stakeholder-sector-body" hidden={!sectorsExpanded} id="stakeholder-sector-bars">
              {result.summary.sectors.length ? (
                <>
                  <div aria-hidden="true" className="stakeholder-sector-stack">
                    {result.summary.sectors.map((sector) => (
                      <span
                        className={`sector-fill-${getSectorTone(sector.sector_code, sector.sector_name, sector.badge_tone)}`}
                        key={sector.sector_id ?? sector.sector_code}
                        style={{ width: `${(sector.count / sectorTotal) * 100}%` }}
                      />
                    ))}
                  </div>
                  <ul className="stakeholder-sector-legend">
                    {result.summary.sectors.map((sector) => (
                      <li key={sector.sector_id ?? sector.sector_code}>
                        <span aria-hidden="true" className={`stakeholder-sector-dot sector-fill-${getSectorTone(sector.sector_code, sector.sector_name, sector.badge_tone)}`} />
                        <span title={sector.sector_name}>{sector.sector_name}</span>
                        <strong>{sector.count}</strong>
                      </li>
                    ))}
                  </ul>
                </>
              ) : <p className="stakeholder-sector-empty">Belum ada data sektor</p>}
            </div>
          </section>
        </section>
      ) : null}

      <section aria-label="Filter daftar stakeholder" className="page-tools stakeholder-tools">
        <label className="search-field stakeholder-search">
          <span className="visually-hidden">Cari stakeholder, domain, atau PIC</span>
          <input
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Cari stakeholder, domain, atau PIC"
            type="search"
            value={searchInput}
          />
        </label>
        <label className="stakeholder-sector-filter">
          <span className="visually-hidden">Filter sektor</span>
          <select className="pill-select" onChange={(event) => { setSectorId(event.target.value); setIndustrySubsector(""); setPage(1); }} value={sectorId}>
            <option value="">Semua sektor</option>
            {sectorId === unassignedSectorFilter ? <option value={unassignedSectorFilter}>Belum ditetapkan</option> : null}
            {sectors.map((sector) => <option key={sector.id} value={sector.id}>{sector.name}</option>)}
          </select>
        </label>
        <label className="stakeholder-filter">
          <span className="visually-hidden">Filter jenis organisasi</span>
          <select className="pill-select" value={organizationType}
            onChange={(event) => { setOrganizationType(event.target.value); setPage(1); }}>
            <option value="">Semua jenis organisasi</option>
            <option value="__unassigned__">Belum diisi</option>
            {organizationTypes.map((row) => <option key={row.code} value={row.code}>{row.label}</option>)}
          </select>
        </label>
        <label className="stakeholder-filter">
          <span className="visually-hidden">Filter ownership</span>
          <select className="pill-select" value={ownershipType}
            onChange={(event) => { setOwnershipType(event.target.value); setPage(1); }}>
            <option value="">Semua ownership</option>
            <option value="__unassigned__">Belum diisi</option>
            {ownershipTypes.map((row) => <option key={row.code} value={row.code}>{row.label}</option>)}
          </select>
        </label>
        <label className="stakeholder-filter">
          <span className="visually-hidden">Filter subsektor</span>
          <select className="pill-select" value={industrySubsector} disabled={!sectorId || sectorId === unassignedSectorFilter}
            onChange={(event) => { setIndustrySubsector(event.target.value); setPage(1); }}>
            <option value="">Semua subsektor</option>
            <option value="__unassigned__">Belum diisi</option>
            {subsectorTypes.map((row) => <option key={row.code} value={row.code}>{row.label}</option>)}
          </select>
        </label>
        <label className="stakeholder-filter">
          <span className="visually-hidden">Filter status stakeholder</span>
          <select className="pill-select" onChange={(event) => {
            const value = event.target.value;
            setStatus(stakeholderStatuses.find((item) => item === value) ?? "");
            setPage(1);
          }} value={status}>
            <option value="">Semua status</option>
            {Object.entries(statusLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <label className="stakeholder-filter">
          <span className="visually-hidden">Filter status NDA</span>
          <select
            className="pill-select"
            disabled={Boolean(result && !result.access.nda)}
            onChange={(event) => { setNdaStatus(event.target.value); setPage(1); }}
            title={result && !result.access.nda ? "Memerlukan permission stakeholder-nda:read" : undefined}
            value={ndaStatus}
          >
            <option value="">{result && !result.access.nda ? "NDA terbatas" : "Semua NDA"}</option>
            {result?.access.nda ? Object.entries(ndaLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>) : null}
          </select>
        </label>
        {canRestore ? (
          <label className="stakeholder-archived-filter">
            <input
              checked={includeArchived}
              onChange={(event) => { setIncludeArchived(event.target.checked); setPage(1); }}
              type="checkbox"
            />
            <span>Tampilkan arsip</span>
          </label>
        ) : null}
        {hasFilters ? <button className="action-button secondary" onClick={resetFilters} type="button">Reset filter</button> : null}
        <details className="stakeholder-column-chooser">
          <summary>Kolom</summary>
          <div aria-label="Pilih kolom tabel stakeholder" className="stakeholder-column-options" role="group">
            <p>Nomor, Stakeholder, dan Aksi selalu ditampilkan.</p>
            {selectableColumns.map(({ id, label }) => (
              <label key={id}>
                <input
                  checked={visibleColumns.has(id)}
                  onChange={() => toggleColumn(id)}
                  type="checkbox"
                />
                <span>{label}</span>
              </label>
            ))}
            <button
              className="tiny-button"
              onClick={() => setVisibleColumns(new Set(selectableColumns.map(({ id }) => id)))}
              type="button"
            >
              Tampilkan semua
            </button>
          </div>
        </details>
      </section>

      {ndaReminders && (ndaReminders.expired > 0 || ndaReminders.expiring_30_days > 0) ? (
        <p className="stakeholder-readonly-note" role="status">
          <Icon name="bell" /> Pengingat NDA formal: {ndaReminders.expired} sudah kedaluwarsa
          dan {ndaReminders.expiring_30_days} akan kedaluwarsa dalam 30 hari.
          Buka tab NDA & Persetujuan pada stakeholder terkait untuk meninjau tanggalnya.
        </p>
      ) : null}
      {mutationError ? <p className="form-error" role="alert">{mutationError}</p> : null}
      {loading ? <LoadingState label="Memuat daftar stakeholder" lines={5} /> : null}
      {error ? (
        <ErrorState description="Daftar stakeholder tidak dapat dimuat. Silakan coba kembali." onRetry={() => setRetry((current) => current + 1)} />
      ) : null}
      {!loading && !error && result?.data.length === 0 ? (
        <EmptyState
          description={hasFilters ? "Tidak ada stakeholder yang cocok dengan pencarian atau filter." : "Belum ada data stakeholder yang tersedia."}
          title="Stakeholder tidak ditemukan"
        />
      ) : null}

      {!loading && !error && result && result.data.length > 0 ? (
        <section aria-labelledby="stakeholder-table-title" className="panel stakeholder-panel">
          <div className="panel-head">
            <div className="stakeholder-table-heading">
              <span aria-hidden="true" className="stakeholder-table-heading-icon"><Icon name="users" /></span>
              <div><h2 id="stakeholder-table-title">Daftar Stakeholder</h2><p>{result.meta.total} data sesuai filter</p></div>
            </div>
            <label className="stakeholder-page-size">
              Tampilkan
              <select
                aria-label="Jumlah stakeholder per halaman"
                className="pill-select"
                value={pageSize}
                onChange={(event) => {
                  const size = Number(event.target.value);
                  if (!pageSizeOptions.some((option) => option === size)) return;
                  setPageSize(size as StakeholderPageSize);
                  setPage(1);
                }}
              >
                {pageSizeOptions.map((size) => (
                  <option key={size} value={size}>{size} baris</option>
                ))}
              </select>
            </label>
          </div>
          <CtisTableView className="table-wrap ctis-mobile-table-wrap" view={tableView} onViewChange={setTableView}
            cardControls={
              <div className="ctis-table-view-sort" role="group" aria-label="Urutkan stakeholder">
                <button type="button" aria-pressed={sort === "name"} onClick={() => setSortField("name")}>
                  Nama{sort === "name" ? (order === "asc" ? " ↑" : " ↓") : ""}
                </button>
                {visibleColumns.has("status") ? (
                  <button type="button" aria-pressed={sort === "status"} onClick={() => setSortField("status")}>
                    Status{sort === "status" ? (order === "asc" ? " ↑" : " ↓") : ""}
                  </button>
                ) : null}
              </div>
            }>
            <table className="data-table stakeholder-table ctis-mobile-card-table">
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th aria-sort={sort === "name" ? (order === "asc" ? "ascending" : "descending") : "none"} scope="col">
                    <button className="table-sort" onClick={() => setSortField("name")} type="button">Stakeholder</button>
                  </th>
                  {visibleColumns.has("sector") ? <th scope="col">Sektor</th> : null}
                  {visibleColumns.has("organization") ? <th scope="col">Jenis organisasi</th> : null}
                  {visibleColumns.has("ownership") ? <th scope="col">Kepemilikan</th> : null}
                  {visibleColumns.has("subsector") ? <th scope="col">Subsektor</th> : null}
                  {visibleColumns.has("supervisor") ? <th scope="col">Pembina Sektor</th> : null}
                  {visibleColumns.has("ctis_label") ? <th scope="col">Labeling CTIS</th> : null}
                  {visibleColumns.has("pic") ? <th scope="col">PIC</th> : null}
                  {visibleColumns.has("whitelist") ? <th scope="col">Aset Whitelist</th> : null}
                  {visibleColumns.has("submitted") ? <th scope="col">Tahun pengajuan</th> : null}
                  {visibleColumns.has("implemented") ? <th scope="col">Tahun mulai implementasi</th> : null}
                  {visibleColumns.has("status") ? (
                    <th aria-sort={sort === "status" ? (order === "asc" ? "ascending" : "descending") : "none"} scope="col">
                      <button className="table-sort" onClick={() => setSortField("status")} type="button">Status</button>
                    </th>
                  ) : null}
                  <th scope="col">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {result.data.map((stakeholder, index) => (
                  <tr key={stakeholder.id}>
                    <td className="text-muted" data-label="No.">{(page - 1) * pageSize + index + 1}</td>
                    <td className="td-primary" data-label="Stakeholder">
                      <StakeholderNameCell
                        id={stakeholder.id}
                        name={stakeholder.name}
                        legalName={stakeholder.legal_name}
                        logoUrl={stakeholder.logo_url}
                      />
                    </td>
                    {visibleColumns.has("sector") ? <td data-label="Sektor"><SectorBadge sector={stakeholder.sector} /></td> : null}
                    {visibleColumns.has("organization") ? <td data-label="Jenis organisasi"><MasterDataBadge label={displayReferenceValue(stakeholder.stakeholder_type, organizationTypes, "Belum diisi")} tone={organizationTypes.find(row => row.code === stakeholder.stakeholder_type)?.badgeTone} /></td> : null}
                    {visibleColumns.has("ownership") ? <td data-label="Kepemilikan"><MasterDataBadge label={stakeholder.ownership_label ?? "Belum diisi"} tone={stakeholder.ownership_badge_tone} /></td> : null}
                    {visibleColumns.has("subsector") ? <td data-label="Subsektor"><MasterDataBadge label={stakeholder.industry_subsector_label ?? "Belum diisi"} tone={stakeholder.subsector_badge_tone} fallback={getSectorTone(stakeholder.sector?.code, stakeholder.sector?.name, stakeholder.sector?.badgeTone)} /></td> : null}
                    {visibleColumns.has("supervisor") ? <td data-label="Pembina Sektor"><MasterDataBadge label={classificationName(stakeholder.pembina_sektor, supervisors)} tone={supervisors.find(row => row.code === stakeholder.pembina_sektor)?.badgeTone} /></td> : null}
                    {visibleColumns.has("ctis_label") ? <td data-label="Labeling CTIS"><MasterDataBadge label={classificationName(stakeholder.labeling_ctis, ctisLabels)} tone={ctisLabels.find(row => row.code === stakeholder.labeling_ctis)?.badgeTone} fallback={dashboardCtisVisual(stakeholder.labeling_ctis).tone} /></td> : null}
                    {visibleColumns.has("pic") ? <td data-label="PIC">{stakeholder.pic_name ?? <span className="text-muted">—</span>}</td> : null}
                    {visibleColumns.has("whitelist") ? <td data-label="Aset Whitelist">{stakeholder.ip_access_restricted ? <span className="text-muted" title="Memerlukan permission stakeholder-ip:read">Terbatas</span> : stakeholder.whitelist_asset_count ?? 0}</td> : null}
                    {visibleColumns.has("submitted") ? <td data-label="Tahun pengajuan">{stakeholderYearDisplay(stakeholder.submitted_at)}</td> : null}
                    {visibleColumns.has("implemented") ? <td data-label="Tahun implementasi">{stakeholderYearDisplay(stakeholder.implemented_at)}</td> : null}
                    {visibleColumns.has("status") ? <td data-label="Status"><span className={`status-chip stakeholder-badge stakeholder-badge-${stakeholder.status}`}>{statusLabels[stakeholder.status as StakeholderStatusFilter] ?? stakeholder.status}</span></td> : null}
                    <td data-label="Aksi">
                      <div className="stakeholder-row-actions">
                        <Link
                          aria-label={`Lihat profil ${stakeholder.name}`}
                          className="stakeholder-action-icon stakeholder-action-view"
                          href={`/stakeholders/${encodeURIComponent(stakeholder.id)}`}
                          title="Lihat Profil"
                        ><Icon name="eye" /></Link>
                        {!includeArchived && canArchive ? (
                          <button
                            aria-label={`Arsipkan ${stakeholder.name} (bukan hapus permanen)`}
                            className="stakeholder-action-icon stakeholder-action-archive"
                            disabled={mutatingId === stakeholder.id}
                            onClick={() => void changeArchiveState(stakeholder.id, true)}
                            title="Arsipkan (bukan hapus permanen)"
                            type="button"
                          ><Icon name="trash" /></button>
                        ) : null}
                        {includeArchived && canRestore ? (
                          <button
                            aria-label={`Pulihkan ${stakeholder.name}`}
                            className="stakeholder-row-action-button"
                            disabled={mutatingId === stakeholder.id}
                            onClick={() => void changeArchiveState(stakeholder.id, false)}
                            type="button"
                          >
                            Pulihkan
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CtisTableView>
          <nav aria-label="Halaman daftar stakeholder" className="stakeholder-pagination">
            <span>Menampilkan {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, result.meta.total)} dari {result.meta.total} data · Halaman {page} dari {totalPages}</span>
            <div className="stakeholder-pagination-controls">
              <button aria-label="Halaman sebelumnya" className="tiny-button" disabled={page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))} type="button">
                <Icon name="arrow-left" />
              </button>
              {paginationPages.map((number, index) => (
                <span className="stakeholder-pagination-item" key={number}>
                  {index > 0 && number - (paginationPages[index - 1] ?? number) > 1 ? <span aria-hidden="true">…</span> : null}
                  <button
                    aria-current={page === number ? "page" : undefined}
                    aria-label={`Halaman ${number}`}
                    className={page === number ? "tiny-button selected" : "tiny-button"}
                    onClick={() => setPage(number)}
                    type="button"
                  >{number}</button>
                </span>
              ))}
              <button aria-label="Halaman berikutnya" className="tiny-button" disabled={page >= totalPages} onClick={() => setPage((current) => Math.min(totalPages, current + 1))} type="button">
                <Icon name="arrow-right" />
              </button>
            </div>
          </nav>
        </section>
      ) : null}
    </>
  );
}
