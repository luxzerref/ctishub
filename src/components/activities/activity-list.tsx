"use client";

import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { CtisTableView, type CtisTableViewMode } from "@/components/ui/ctis-table-view";
import { useCallback, useEffect, useState } from "react";

import { useReferenceOptions } from "@/components/ui/reference-select";
import { MasterDataBadge } from "@/components/stakeholders/master-data-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingState } from "@/components/ui/loading-state";
import {
  activityStatusLabels,
  activityTypeLabels,
  activityStatuses,
  type ActivityStatus,
  type ActivityType,
} from "@/modules/activities/contract";
import type { ActivityDto, ActivityListResult, ActivitySortField, ActivityStakeholderDto } from "@/modules/activities/read";
import { formatJakartaDateTime } from "@/modules/activities/time";

const pageSize = 20;
type StakeholderResponse = { data: ActivityStakeholderDto[] };

export function ActivityList({
  canCreate = false,
  canUpdate = false,
  canArchive = false,
  canRestore = false,
  canReadStakeholders = false,
}: {
  canCreate?: boolean;
  canUpdate?: boolean;
  canArchive?: boolean;
  canRestore?: boolean;
  canReadStakeholders?: boolean;
}) {
  const [result, setResult] = useState<ActivityListResult | null>(null);
  const [stakeholders, setStakeholders] = useState<ActivityStakeholderDto[]>([]);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [activityType, setActivityType] = useState("");
  const { options: activityTypeChoices } = useReferenceOptions("activity_type");
  const [status, setStatus] = useState("");
  const [month, setMonth] = useState("");
  const [year, setYear] = useState("");
  const [stakeholderId, setStakeholderId] = useState("");
  const [stakeholderSearch, setStakeholderSearch] = useState("");
  const [pic, setPic] = useState("");
  const [sort, setSort] = useState<ActivitySortField>("starts_at");
  const [order, setOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [tableView, setTableView] = useState<CtisTableViewMode>("table");
  const [includeArchived, setIncludeArchived] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [mutatingId, setMutatingId] = useState<string | null>(null);
  const [mutationError, setMutationError] = useState("");
  const [mutationSuccess, setMutationSuccess] = useState("");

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
      if (activityType) query.set("activity_type", activityType);
      if (status) query.set("status", status);
      if (month) query.set("month", month);
      if (year) query.set("year", year);
      if (stakeholderId) query.set("stakeholder_id", stakeholderId);
      if (pic.trim()) query.set("pic", pic.trim());
      if (includeArchived) query.set("include_archived", "true");
      const response = await fetch(`/api/v1/activities?${query}`, { cache: "no-store", signal });
      if (!response.ok) throw new Error("Activities request failed.");
      const data = (await response.json()) as ActivityListResult;
      if (!signal.aborted) setResult(data);
    } catch {
      if (!signal.aborted) setError(true);
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, [activityType, includeArchived, month, order, page, pic, search, sort, stakeholderId, status, year]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load, retry]);

  useEffect(() => {
    if (!canReadStakeholders) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const query = new URLSearchParams();
      if (stakeholderSearch.trim()) query.set("search", stakeholderSearch.trim());
      void fetch(`/api/v1/activities/stakeholders?${query}`, { cache: "no-store", signal: controller.signal })
        .then(async (response) => {
          if (!response.ok) throw new Error("Stakeholder options request failed.");
          const data = (await response.json()) as StakeholderResponse;
          if (!controller.signal.aborted) {
            setStakeholders((current) =>
              [...new Map([...current, ...data.data].map((item) => [item.id, item])).values()],
            );
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) setMutationError("Pilihan stakeholder tidak dapat dimuat.");
        });
    }, 180);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [canReadStakeholders, stakeholderSearch]);

  const totalPages = result ? Math.max(1, Math.ceil(result.meta.total / pageSize)) : 1;
  const setSortField = (field: ActivitySortField) => {
    if (sort === field) setOrder((current) => current === "asc" ? "desc" : "asc");
    else {
      setSort(field);
      setOrder(field === "starts_at" ? "desc" : "asc");
    }
    setPage(1);
  };
  const resetFilters = () => {
    setSearchInput("");
    setSearch("");
    setActivityType("");
    setStatus("");
    setMonth("");
    setYear("");
    setStakeholderId("");
    setStakeholderSearch("");
    setPic("");
    setIncludeArchived(false);
    setPage(1);
  };
  const hasFilters = Boolean(searchInput || activityType || status || month || year || stakeholderId || pic || includeArchived);
  const summaryCount = (key: ActivityStatus) => result?.summary.status_counts[key] ?? 0;

  async function updateActivityState(activity: ActivityDto, action: "cancel" | "archive" | "restore") {
    const labels = {
      cancel: "Batalkan kegiatan ini? Statusnya akan berubah menjadi Dibatalkan.",
      archive: "Arsipkan kegiatan ini? Data tidak akan dihapus.",
      restore: "Pulihkan kegiatan ini dari arsip?",
    };
    if (!window.confirm(labels[action])) return;
    setMutatingId(activity.id);
    setMutationError("");
    setMutationSuccess("");
    try {
      const response = await fetch(
        action === "restore"
          ? `/api/v1/activities/${encodeURIComponent(activity.id)}/restore`
          : `/api/v1/activities/${encodeURIComponent(activity.id)}`,
        action === "cancel"
          ? {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ status: "CANCELLED" }),
            }
          : { method: action === "archive" ? "DELETE" : "POST" },
      );
      if (!response.ok) {
        setMutationError(response.status === 403
          ? "Akun Anda belum memiliki permission untuk aksi ini."
          : "Status kegiatan belum berhasil diubah.");
        return;
      }
      setMutationSuccess(action === "cancel" ? "Kegiatan berhasil dibatalkan." : action === "archive" ? "Kegiatan berhasil diarsipkan." : "Kegiatan berhasil dipulihkan.");
      setRetry((current) => current + 1);
    } catch {
      setMutationError("Layanan tidak dapat dijangkau. Coba kembali.");
    } finally {
      setMutatingId(null);
    }
  }

  return (
    <>
      {canCreate ? (
        <div className="activity-create-action">
          <Link className="action-button ctis-action ctis-action--save" href="/activities/new">+ Tambah Kegiatan</Link>
        </div>
      ) : null}
      {result ? (
        <section aria-label="Statistik kegiatan" className="activity-summary">
          <article className="activity-summary-card">
            <span>Total Kegiatan</span>
            <strong>{result.summary.total}</strong>
            <small>sesuai filter selain status</small>
          </article>
          {(["SCHEDULED", "COMPLETED", "CANCELLED"] as const).map((key) => (
            <article className={`activity-summary-card activity-summary-${key.toLowerCase()}`} key={key}>
              <span>{activityStatusLabels[key]}</span>
              <strong>{summaryCount(key)}</strong>
              <small>sesuai filter selain status</small>
            </article>
          ))}
        </section>
      ) : null}

      <section aria-label="Filter daftar kegiatan" className="page-tools activity-tools">
        <label className="search-field activity-search">
          <span className="visually-hidden">Cari nama kegiatan</span>
          <input onChange={(event) => setSearchInput(event.target.value)} placeholder="Cari nama kegiatan" type="search" value={searchInput} />
        </label>
        <label className="activity-filter">
          <span className="visually-hidden">Jenis kegiatan</span>
          <select className="pill-select" onChange={(event) => { setActivityType(event.target.value); setPage(1); }} value={activityType}>
            <option value="">Semua jenis</option>
            {activityTypeChoices.map((choice) => <option key={choice.code} value={choice.code}>{choice.label}</option>)}
            {activityType && !activityTypeChoices.some((choice) => choice.code === activityType) ? (
              <option value={activityType}>{activityType} (nonaktif)</option>
            ) : null}
          </select>
        </label>
        <label className="activity-filter">
          <span className="visually-hidden">Status kegiatan</span>
          <select className="pill-select" onChange={(event) => { setStatus(event.target.value); setPage(1); }} value={status}>
            <option value="">Semua status</option>
            {activityStatuses.map((key) => <option key={key} value={key}>{activityStatusLabels[key]}</option>)}
          </select>
        </label>
        <label className="activity-filter activity-month-filter">
          <span className="visually-hidden">Bulan</span>
          <select className="pill-select" onChange={(event) => {
            setMonth(event.target.value);
            if (event.target.value && !year) setYear(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric" }).format(new Date()));
            setPage(1);
          }} value={month}>
            <option value="">Semua bulan</option>
            {Array.from({ length: 12 }, (_, index) => index + 1).map((value) => (
              <option key={value} value={value}>{new Intl.DateTimeFormat("id-ID", { month: "long", timeZone: "Asia/Jakarta" }).format(new Date(Date.UTC(2025, value - 1, 1)))}</option>
            ))}
          </select>
        </label>
        <label className="activity-filter activity-year-filter">
          <span className="visually-hidden">Tahun</span>
          <input aria-label="Tahun" className="pill-select" max="2200" min="2000" onChange={(event) => {
            setYear(event.target.value);
            if (!event.target.value) setMonth("");
            setPage(1);
          }} placeholder="Tahun" type="number" value={year} />
        </label>
        <label className="activity-filter activity-pic-filter">
          <span className="visually-hidden">Filter PIC</span>
          <input className="pill-select" maxLength={160} onChange={(event) => { setPic(event.target.value); setPage(1); }} placeholder="PIC" value={pic} />
        </label>
        {canReadStakeholders ? (
          <>
            <label className="search-field activity-stakeholder-search">
              <span className="visually-hidden">Cari stakeholder untuk filter</span>
              <input onChange={(event) => setStakeholderSearch(event.target.value)} placeholder="Cari stakeholder" type="search" value={stakeholderSearch} />
            </label>
            <label className="activity-filter">
              <span className="visually-hidden">Filter stakeholder</span>
              <select className="pill-select" onChange={(event) => { setStakeholderId(event.target.value); setPage(1); }} value={stakeholderId}>
                <option value="">Semua stakeholder</option>
                {stakeholders.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
          </>
        ) : null}
        {canRestore ? (
          <label className="stakeholder-archived-filter">
            <input checked={includeArchived} onChange={(event) => { setIncludeArchived(event.target.checked); setPage(1); }} type="checkbox" />
            <span>Tampilkan arsip</span>
          </label>
        ) : null}
        {hasFilters ? <button className="action-button secondary" onClick={resetFilters} type="button">Reset filter</button> : null}
      </section>

      {mutationError ? <p className="form-error" role="alert">{mutationError}</p> : null}
      {mutationSuccess ? <p className="activity-success" role="status">{mutationSuccess}</p> : null}
      {loading ? <LoadingState label="Memuat daftar kegiatan" lines={5} /> : null}
      {error ? (
        <ErrorState description="Daftar kegiatan tidak dapat dimuat. Silakan coba kembali." onRetry={() => setRetry((current) => current + 1)} />
      ) : null}
      {!loading && !error && result?.data.length === 0 ? (
        <EmptyState
          description={hasFilters ? "Tidak ada kegiatan yang cocok dengan pencarian atau filter." : "Belum ada kegiatan yang tersedia."}
          title="Kegiatan tidak ditemukan"
        />
      ) : null}

      {!loading && !error && result && result.data.length > 0 ? (
        <section aria-labelledby="activity-table-title" className="panel activity-panel">
          <div className="panel-head">
            <div className="stakeholder-table-heading"><span aria-hidden="true" className="stakeholder-table-heading-icon"><Icon name="activity" /></span><div><h2 id="activity-table-title">Daftar Kegiatan</h2><p>{result.meta.total} data sesuai filter</p></div></div>
          </div>
          <CtisTableView className="table-wrap ctis-mobile-table-wrap" view={tableView} onViewChange={setTableView}
            cardControls={<div className="ctis-table-view-sort" role="group" aria-label="Urutkan data">
              <button type="button" aria-pressed={sort === "title"} onClick={() => setSortField("title")}>Nama</button>
              <button type="button" aria-pressed={sort === "status"} onClick={() => setSortField("status")}>Status</button>
            </div>}>
            <table className="data-table activity-table ctis-operational-table ctis-mobile-card-table">
              <thead>
                <tr>
                  <th scope="col">No.</th>
                  <th aria-sort={sort === "title" ? (order === "asc" ? "ascending" : "descending") : "none"} scope="col"><button className="table-sort" onClick={() => setSortField("title")} type="button">Nama Kegiatan</button></th>
                  <th aria-sort={sort === "activity_type" ? (order === "asc" ? "ascending" : "descending") : "none"} scope="col"><button className="table-sort" onClick={() => setSortField("activity_type")} type="button">Jenis</button></th>
                  <th scope="col">Stakeholder</th>
                  <th aria-sort={sort === "starts_at" ? (order === "asc" ? "ascending" : "descending") : "none"} scope="col"><button className="table-sort" onClick={() => setSortField("starts_at")} type="button">Jadwal</button></th>
                  <th aria-sort={sort === "pic_name" ? (order === "asc" ? "ascending" : "descending") : "none"} scope="col"><button className="table-sort" onClick={() => setSortField("pic_name")} type="button">PIC</button></th>
                  <th scope="col">Lokasi / Media</th>
                  <th aria-sort={sort === "status" ? (order === "asc" ? "ascending" : "descending") : "none"} scope="col"><button className="table-sort" onClick={() => setSortField("status")} type="button">Status</button></th>
                  <th scope="col">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {result.data.map((activity, index) => (
                  <tr key={activity.id}>
                    <td className="text-muted" data-label="No.">{(page - 1) * pageSize + index + 1}</td>
                    <td className="td-primary" data-label="Nama Kegiatan">
                      <Link href={`/activities/${encodeURIComponent(activity.id)}`}>{activity.title}</Link>
                    </td>
                    <td data-label="Jenis"><MasterDataBadge label={activityTypeChoices.find((choice) => choice.code === activity.activity_type)?.label ?? activityTypeLabels[activity.activity_type as ActivityType] ?? activity.activity_type} tone={activityTypeChoices.find(choice => choice.code === activity.activity_type)?.badgeTone} /></td>
                    <td data-label="Stakeholder">
                      {!result.access.stakeholders ? <span className="text-muted" title="Memerlukan stakeholders:read">Terbatas</span>
                        : activity.stakeholders.length === 0 ? <span className="activity-internal">Internal</span>
                          : <details className="activity-stakeholder-details">
                              <summary aria-label={`Stakeholder: ${activity.stakeholders.map(({ name }) => name).join(", ")}`}>
                                {activity.stakeholders[0].name}
                                {activity.stakeholders.length > 1 ? <small className="activity-more-stakeholders">+{activity.stakeholders.length - 1} lainnya</small> : null}
                              </summary>
                              <ul>{activity.stakeholders.map(({ id, name }) => <li key={id}>{name}</li>)}</ul>
                            </details>}
                    </td>
                    <td data-label="Jadwal"><div>
                      <time dateTime={activity.starts_at}>{formatJakartaDateTime(activity.starts_at)}</time>
                      <small className="activity-end-time">{activity.ends_at ? "s.d. " + formatJakartaDateTime(activity.ends_at) : "Selesai: belum ditentukan"}</small>
                    </div></td>
                    <td data-label="PIC">{activity.pic_name ?? "—"}</td>
                    <td data-label="Lokasi / Media"><div>
                      <span>{activity.method ?? "Belum ditentukan"}</span>
                      <small className="activity-end-time">
                        {activity.meeting_url ? <a href={activity.meeting_url} rel="noreferrer" target="_blank">Link meeting</a> : activity.location ?? "—"}
                      </small>
                    </div></td>
                    <td data-label="Status"><span className={`status-chip activity-status activity-status-${activity.status.toLowerCase()}`}>{activityStatusLabels[activity.status as ActivityStatus] ?? activity.status}</span></td>
                    <td data-label="Aksi">
                      <div className="stakeholder-row-actions">
                        <Link aria-label={`Lihat kegiatan ${activity.title}`} title="Lihat kegiatan" className="stakeholder-action-icon stakeholder-action-view" href={`/activities/${encodeURIComponent(activity.id)}`}><Icon name="eye" /></Link>
                        {!includeArchived && canUpdate ? <Link aria-label={`Edit ${activity.title}`} title="Edit" className="stakeholder-action-icon ctis-row-edit" href={`/activities/${encodeURIComponent(activity.id)}?edit=true`}><Icon name="pencil" /></Link> : null}
                        {!includeArchived && canUpdate && activity.status !== "CANCELLED" ? (
                          <button aria-label={`Batalkan ${activity.title}`} title="Batalkan kegiatan" className="stakeholder-action-icon ctis-row-cancel" disabled={mutatingId === activity.id} onClick={() => void updateActivityState(activity, "cancel")} type="button"><Icon name="ban" /></button>
                        ) : null}
                        {!includeArchived && canArchive ? (
                          <button aria-label={`Arsipkan ${activity.title} (bukan hapus permanen)`} title="Arsipkan (bukan hapus permanen)" className="stakeholder-action-icon stakeholder-action-archive" disabled={mutatingId === activity.id} onClick={() => void updateActivityState(activity, "archive")} type="button"><Icon name="trash" /></button>
                        ) : null}
                        {includeArchived && canRestore ? (
                          <button aria-label={`Pulihkan ${activity.title}`} title="Pulihkan" className="stakeholder-action-icon ctis-row-restore" disabled={mutatingId === activity.id} onClick={() => void updateActivityState(activity, "restore")} type="button"><Icon name="refresh-cw" /></button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CtisTableView>
          <nav aria-label="Halaman daftar kegiatan" className="stakeholder-pagination">
            <span>Halaman {page} dari {totalPages}</span>
            <div>
              <button className="tiny-button" disabled={page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))} type="button">Sebelumnya</button>
              <button className="tiny-button" disabled={page >= totalPages} onClick={() => setPage((current) => Math.min(totalPages, current + 1))} type="button">Berikutnya</button>
            </div>
          </nav>
        </section>
      ) : null}
    </>
  );
}
