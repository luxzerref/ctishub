"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import { Icon, type IconName } from "@/components/ui/icon";
import { SectionHero } from "@/components/layout/section-hero";
import { DashboardYearClassificationChart } from "@/components/dashboard/dashboard-year-classification-chart";
import { DashboardPastelBar, DashboardPastelPanelHeading } from "@/components/dashboard/dashboard-pastel-components";
import { dashboardCtisVisual, dashboardSectorIcons, dashboardYearTone, dashboardVmStatusVisual, dashboardVmEnvironmentVisual } from "@/components/dashboard/dashboard-category-visual";
import { getSectorTone } from "@/components/stakeholders/sector-badge";
import {
  visibleDashboardSectors,
  visibleDashboardSectorOptions,
  visibleDashboardSectorStatusRows,
  visibleDashboardStatusItems,
  selectedDashboardStatusCount,
} from "@/modules/dashboard/presentation";
import { selectedDashboardBreakdownRows } from "@/modules/dashboard/implementation-series";
import type { DashboardSummary as DashboardSummaryData } from "@/modules/dashboard/summary";
import { stakeholderStatuses, unassignedSectorFilter } from "@/modules/stakeholders/contract";
import { activityStatusLabels } from "@/modules/activities/contract";
import { formatJakartaDateTime } from "@/modules/activities/time";
import { vmStatusLabel } from "@/components/infrastructure/vm-asset-types";

type DashboardResponse = { data: DashboardSummaryData };
type StakeholderStatus = (typeof stakeholderStatuses)[number];

const numberFormat = new Intl.NumberFormat("id-ID");
const stakeholderStatusLabels: Record<StakeholderStatus, string> = {
  active: "Aktif",
  expired: "Kedaluwarsa",
  in_progress: "Proses",
  queued: "Antrian",
  interested: "Minat",
};
const statusCards: Array<{ status: StakeholderStatus; tone: string }> = [
  { status: "active", tone: "teal" },
  { status: "in_progress", tone: "amber" },
  { status: "queued", tone: "purple" },
  { status: "interested", tone: "cyan" },
  { status: "expired", tone: "rose" },
];
const monitoringPanels: Array<{ status: StakeholderStatus; title: string; tone: string }> = [
  { status: "active", title: "STAKEHOLDER AKTIF PER SEKTOR", tone: "teal" },
  { status: "in_progress", title: "STAKEHOLDER PROSES PER SEKTOR", tone: "amber" },
  { status: "queued", title: "STAKEHOLDER DALAM ANTRIAN PER SEKTOR", tone: "purple" },
  { status: "interested", title: "STAKEHOLDER MINAT PER SEKTOR", tone: "cyan" },
  { status: "expired", title: "STAKEHOLDER KEDALUWARSA PER SEKTOR", tone: "rose" },
];
const statusIcons: Record<StakeholderStatus, IconName> = {
  active: "check-circle", in_progress: "refresh-cw", queued: "layers",
  interested: "star", expired: "clock",
};
const monitoringCountLabels: Record<StakeholderStatus, string> = {
  active: "Stakeholder Aktif", in_progress: "Stakeholder Proses",
  queued: "Stakeholder Antrian", interested: "Stakeholder Minat",
  expired: "Stakeholder Kedaluwarsa",
};

const defaultVisibleStatuses: StakeholderStatus[] = ["active", "in_progress", "queued"];
const monitoringDescriptions: Record<StakeholderStatus, string> = {
  active: "Stakeholder yang telah menjadi konstituen dan dapat berkontribusi secara aktif melalui platform CTIS.",
  in_progress: "Stakeholder yang telah mengikuti kickoff meeting, tetapi belum menjalani bimbingan teknis sehingga belum dapat berkontribusi secara aktif melalui platform CTIS.",
  queued: "Stakeholder yang telah mengajukan surat permohonan dan sedang menunggu tindak lanjut dari tim internal BSSN.",
  interested: "Stakeholder yang telah menyatakan minat untuk bergabung dalam platform CTIS.",
  expired: "Stakeholder dengan masa berlaku partisipasi yang telah berakhir.",
};

const internalModules: Array<{ title: string; description: string; href: string; icon: IconName }> = [
  { title: "Kegiatan Tim", description: "Kelola aktivitas dan kolaborasi tim.", href: "/activities", icon: "users" },
  { title: "Agenda & Kalender", description: "Lihat agenda dan jadwal kegiatan.", href: "/calendar", icon: "activity" },
  { title: "Aset & Infrastruktur", description: "Pantau inventaris VM dan aset.", href: "/infrastructure", icon: "layers" },
  { title: "Pelaporan", description: "Akses laporan operasional.", href: "/reports", icon: "chart" },
  { title: "Dokumen", description: "Kelola dokumen dan NDA.", href: "/documents", icon: "file" },
  { title: "Keuangan & Dinas", description: "Akses administrasi keuangan dan dinas.", href: "/finance", icon: "file" },
];

function stakeholderHref(filters: { sectorId?: string | null; status?: string }): string {
  const params = new URLSearchParams();
  if (filters.sectorId !== undefined) {
    params.set("sector_id", filters.sectorId ?? unassignedSectorFilter);
  }
  if (filters.status) params.set("stakeholder_status", filters.status);
  return `/stakeholders?${params.toString()}`;
}

function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date(value));
}

function activityStatusLabel(value: string): string {
  return Object.entries(activityStatusLabels).find(([status]) => status === value)?.[1] ?? value;
}

function Skeleton() {
  return (
    <div aria-label="Memuat ringkasan dashboard" className="dashboard-skeleton" role="status">
      <div className="dashboard-executive">
        <div className="panel dashboard-skeleton-panel" />
        <div className="panel dashboard-skeleton-panel" />
      </div>
      <div className="dashboard-monitoring">
        <div className="panel dashboard-skeleton-panel" />
        <div className="panel dashboard-skeleton-panel" />
        <div className="panel dashboard-skeleton-panel" />
      </div>
      <div className="dashboard-operations">
        <div className="panel dashboard-skeleton-panel" />
        <div className="panel dashboard-skeleton-panel" />
      </div>
    </div>
  );
}

export function DashboardSummary({ view = "progress" }: { view?: "progress" | "internal" } = {}) {
  const [summary, setSummary] = useState<DashboardSummaryData | null>(null);
  const [sectorFilter, setSectorFilter] = useState("");
  const [selectedStatuses, setSelectedStatuses] = useState<StakeholderStatus[]>(defaultVisibleStatuses);
  const [showUnassigned, setShowUnassigned] = useState(false);
  const [showZero, setShowZero] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);

  const load = useCallback(async (signal: AbortSignal) => {
    setLoading(true);
    setError(false);
    const params = new URLSearchParams();
    if (view === "progress" && sectorFilter) params.set("sector_id", sectorFilter);
    // The API retains all statuses. Checkboxes control displayed series only,
    // keeping the headline total and sector distribution honest.
    const query = params.toString();
    try {
      const response = await fetch(`/api/v1/dashboard/summary${query ? `?${query}` : ""}`, {
        headers: { Accept: "application/json" },
        cache: "no-store",
        signal,
      });
      if (!response.ok) throw new Error("Dashboard data could not be loaded.");
      const result = (await response.json()) as DashboardResponse;
      if (!signal.aborted) setSummary(result.data);
    } catch {
      if (!signal.aborted) setError(true);
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, [sectorFilter, view]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load, retry]);

  const stakeholder = summary?.stakeholders;
  const statusCounts = useMemo(
    () => new Map(stakeholder?.by_status.map(({ status, count }) => [status, count]) ?? []),
    [stakeholder],
  );
  const visibility = useMemo(() => ({ showUnassigned, showZero }), [showUnassigned, showZero]);
  const visibleSectors = useMemo(() =>
    visibleDashboardSectors(stakeholder?.by_sector ?? [], visibility),
  [stakeholder, visibility]);
  const sectorOptions = useMemo(() =>
    visibleDashboardSectorOptions(stakeholder?.sector_options ?? [], stakeholder?.by_sector ?? [], visibility, sectorFilter),
  [stakeholder, visibility, sectorFilter]);
  const sectorCounts = useMemo(
    () => new Map(stakeholder?.by_sector_status.map(({ sector_id, status, count }) => [
      `${sector_id ?? unassignedSectorFilter}:${status}`,
      count,
    ]) ?? []),
    [stakeholder],
  );
  const selectedStatusSet = useMemo(() => new Set<string>(selectedStatuses), [selectedStatuses]);
  const visibleStatusCards = visibleDashboardStatusItems(statusCards, selectedStatusSet, statusCounts, showZero);
  const visibleMonitoringPanels = visibleDashboardStatusItems(monitoringPanels, selectedStatusSet, statusCounts, showZero);
  const selectedStatusCount = selectedDashboardStatusCount(statusCounts, selectedStatuses);
  const sectorMaximum = Math.max(1, ...visibleSectors.map(({ count }) => count));
  const ctisLabelRows = useMemo(() => selectedDashboardBreakdownRows(
    stakeholder?.by_ctis_label ?? [], selectedStatusSet, visibility,
    (row) => row.label_code === null,
  ).sort((left, right) => right.selectedCount - left.selectedCount ||
    left.label_name.localeCompare(right.label_name, "id-ID")),
  [stakeholder, selectedStatusSet, visibility]);
  // The no-date bucket is not a calendar year. Keep it outside the year bars.
  const implementationYearRows = useMemo(() => selectedDashboardBreakdownRows(
    stakeholder?.by_implementation_year ?? [], selectedStatusSet,
    { showZero, showUnassigned: false }, (row) => row.year === null,
  ), [stakeholder, selectedStatusSet, showZero]);
  const ctisLabelMaximum = Math.max(1, ...ctisLabelRows.map((row) => row.selectedCount));
  const implementationYearMaximum = Math.max(1, ...implementationYearRows.map((row) => row.selectedCount));
  const yearUnassignedCount = stakeholder?.by_implementation_year
    .find((row) => row.year === null)?.by_status
    .filter((item) => selectedStatusSet.has(item.status))
    .reduce((sum, item) => sum + item.count, 0) ?? 0;
  const vmStatuses = summary?.vm_inventory?.by_status.filter(({ count }) => showZero || count > 0) ?? [];
  const vmEnvironments = summary?.vm_inventory?.by_environment.filter(({ environment, count }) =>
    (showZero || count > 0) && (showUnassigned || Boolean(environment?.trim())),
  ) ?? [];

  return (
    <>
      <SectionHero
        eyebrow={view === "progress" ? "CTIS IMPLEMENTATION" : "CTIS OPERATIONS"}
        title={view === "progress" ? "DASHBOARD PROGRESS IMPLEMENTASI" : "DASHBOARD INTERNAL TIM"}
        description={view === "progress"
          ? "Distribusi stakeholder dan tahapan implementasi platform CTIS."
          : "Agenda, aktivitas tim, aset, dan akses ke pelaporan operasional."}
      />

      {view === "progress" ? (
      <section aria-label="Filter dashboard" className="dashboard-filter-bar">
        <label>
          <span>Sektor</span>
          <select
            disabled={!summary?.stakeholders}
            onChange={(event) => setSectorFilter(event.target.value)}
            value={sectorFilter}
          >
            <option value="">Semua sektor</option>
            {sectorOptions.map((sector) => (
              <option key={sector.sector_id ?? unassignedSectorFilter} value={sector.sector_id ?? unassignedSectorFilter}>
                {sector.sector_name}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="dashboard-status-picker" disabled={!summary?.stakeholders}>
          <legend>Status yang ditampilkan</legend>
          <div className="dashboard-status-picker-options">
            {statusCards.map(({ status, tone }) => (
              <label className={`dashboard-status-choice ${tone}`} key={status}>
                <input
                  checked={selectedStatusSet.has(status)}
                  onChange={(event) => setSelectedStatuses((current) =>
                    event.target.checked
                      ? stakeholderStatuses.filter((item) => item === status || current.includes(item))
                      : current.filter((item) => item !== status))}
                  type="checkbox"
                />
                <span>{stakeholderStatusLabels[status]}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div aria-label="Opsi visualisasi" className="dashboard-visibility-options" role="group">
          <label className="dashboard-visibility-toggle">
            <input
              checked={showUnassigned}
              onChange={(event) => {
                const enabled = event.target.checked;
                setShowUnassigned(enabled);
                if (!enabled && sectorFilter === unassignedSectorFilter) setSectorFilter("");
              }}
              type="checkbox"
            />
            <span>Tampilkan belum ditetapkan</span>
          </label>
          <label className="dashboard-visibility-toggle">
            <input checked={showZero} onChange={(event) => setShowZero(event.target.checked)} type="checkbox" />
            <span>Tampilkan nilai 0</span>
          </label>
        </div>
        <button
          className="pill-select"
          onClick={() => {
            setSectorFilter("");
            setSelectedStatuses([...defaultVisibleStatuses]);
            setShowUnassigned(false);
            setShowZero(false);
          }}
          type="button"
        >
          Reset filter
        </button>
      </section>
      ) : null}

      {loading ? <Skeleton /> : null}
      {error ? (
        <section aria-labelledby="dashboard-error-title" className="panel dashboard-error" role="alert">
          <div>
            <h2 id="dashboard-error-title">Ringkasan tidak tersedia</h2>
            <p>Data dashboard belum dapat dimuat.</p>
          </div>
          <button className="pill-select" onClick={() => setRetry((current) => current + 1)} type="button">
            Coba lagi
          </button>
        </section>
      ) : null}
      {!loading && !error && summary ? (
        <>
          {view === "progress" ? (stakeholder ? (
            <>
              <section aria-label="Executive overview stakeholder" className="dashboard-executive">
                <section aria-labelledby="dashboard-stakeholder-total-title" className="panel dashboard-executive-panel dashboard-summary-panel">
                  <div className="panel-head">
                    <div className="panel-head-left">
                      <span className="panel-icon"><Icon name="users" /></span>
                      <div>
                        <h2 id="dashboard-stakeholder-total-title">JUMLAH STAKEHOLDER</h2>
                        <p>Jumlah keseluruhan stakeholder yang terdata di database CTIS.</p>
                      </div>
                    </div>
                  </div>
                  <div className="dashboard-total">
                    <strong>{numberFormat.format(stakeholder.total)}</strong>
                    <span>Stakeholder</span>
                  </div>
                  <div className="dashboard-status-cards">
                    {visibleStatusCards.map(({ status, tone }) => (
                      <Link
                        aria-label={`Lihat stakeholder status ${stakeholderStatusLabels[status]}, ${numberFormat.format(statusCounts.get(status) ?? 0)} data`}
                        className={`dashboard-status-card ${tone}`}
                        href={stakeholderHref({ status })}
                        key={status}
                      >
                        <span className="dashboard-status-card-heading">
                          <span className="dashboard-status-card-icon"><Icon name={statusIcons[status]} /></span>
                          <span className="dashboard-status-card-label">{stakeholderStatusLabels[status]}</span>
                        </span>
                        <strong>{numberFormat.format(statusCounts.get(status) ?? 0)}</strong>
                      </Link>
                    ))}
                  </div>
                  <div className="dashboard-selected-coverage">
                    <div className="dashboard-selected-coverage-label">
                      <span>Stakeholder pada status yang ditampilkan</span>
                      <strong>{numberFormat.format(selectedStatusCount)}
                        <small> dari {numberFormat.format(stakeholder.total)}</small>
                      </strong>
                    </div>
                    <div
                      aria-label={`${numberFormat.format(selectedStatusCount)} dari ${numberFormat.format(stakeholder.total)} stakeholder pada status yang dipilih`}
                      className="dashboard-selected-coverage-track"
                      role="img"
                    >
                      {visibleStatusCards.map(({ status, tone }) => (
                        <span
                          aria-hidden="true"
                          className={`dashboard-selected-coverage-segment ${tone}`}
                          key={status}
                          style={{ width: `${stakeholder.total > 0 ? ((statusCounts.get(status) ?? 0) / stakeholder.total) * 100 : 0}%` }}
                        />
                      ))}
                    </div>
                  </div>
                  {stakeholder.by_status.some(({ status }) => !stakeholderStatuses.some((known) => known === status)) ? (
                    <div className="dashboard-unknown-status">
                      <strong>Status di luar daftar terdefinisi</strong>
                      {stakeholder.by_status
                        .filter(({ status }) => !stakeholderStatuses.some((known) => known === status))
                        .map(({ status, count }) => (
                          <span key={status}>{status}: {numberFormat.format(count)}</span>
                        ))}
                    </div>
                  ) : null}
                </section>

                <section aria-labelledby="dashboard-sector-title" className="panel dashboard-executive-panel dashboard-sector-panel">
                  <div className="panel-head">
                    <div className="panel-head-left">
                      <span className="panel-icon cyan"><Icon name="chart" /></span>
                      <div>
                        <h2 id="dashboard-sector-title">JUMLAH STAKEHOLDER PADA SEKTOR</h2>
                        <p>Distribusi stakeholder menurut sektor IIV dalam Perpres Nomor 82 Tahun 2022; “Lainnya” merupakan kategori internal CTIS.</p>
                      </div>
                    </div>
                  </div>
                  {visibleSectors.length ? (
                    <ul className="dashboard-sector-bars">
                      {visibleSectors.map((sector) => {
                        return (
                          <li className={`dashboard-sector-tone-${getSectorTone(sector.sector_code, sector.sector_name, sector.badge_tone)}`} key={sector.sector_id ?? sector.sector_code}>
                            <Link
                              aria-label={`Lihat ${numberFormat.format(sector.count)} stakeholder pada sektor ${sector.sector_name}`}
                              href={stakeholderHref({ sectorId: sector.sector_id })}
                            >
                              <span className="dashboard-sector-name">
                                <span className="dashboard-sector-glyph">
                                  <Icon name={dashboardSectorIcons[getSectorTone(sector.sector_code, sector.sector_name)]} />
                                </span>
                                <span className="dashboard-sector-label">{sector.sector_name}</span>
                              </span>
                              <span aria-hidden="true" className="dashboard-bar-track">
                                <i style={{ width: `${(sector.count / sectorMaximum) * 100}%` }} />
                              </span>
                              <strong>{numberFormat.format(sector.count)}</strong>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="empty-state">Tidak ada sektor dengan data untuk filter dan opsi tampilan ini.</p>
                  )}
                </section>
              </section>

              <section aria-label="Distribusi Labeling CTIS dan tahun mulai implementasi" className="dashboard-new-chart-grid">
                <section aria-labelledby="dashboard-ctis-label-chart-title"
                  className="panel dashboard-data-chart-panel dashboard-pastel-panel dashboard-sector-tone-transport">
                  <DashboardPastelPanelHeading
                    id="dashboard-ctis-label-chart-title"
                    icon="layers"
                    title="STAKEHOLDER BERDASARKAN LABELING CTIS"
                    description="Jumlah stakeholder per label sesuai sektor dan status yang dipilih."
                  />
                  {ctisLabelRows.length ? (
                    <ul className="dashboard-ctis-label-bars dashboard-pastel-bars">
                      {ctisLabelRows.map((row) => (
                        <DashboardPastelBar
                          key={row.label_code ?? "unassigned"}
                          name={row.label_name}
                          count={row.selectedCount}
                          maximum={ctisLabelMaximum}
                          visual={dashboardCtisVisual(row.label_code, row.badge_tone)}
                        />
                      ))}
                    </ul>
                  ) : (
                    <p className="empty-state">Tidak ada Labeling CTIS untuk kombinasi filter ini.</p>
                  )}
                  <p className="dashboard-data-chart-caption">
                    Label belum diisi tetap dihitung dalam total. Aktifkan “Tampilkan belum ditetapkan” untuk melihatnya.
                  </p>                </section>

                <section aria-labelledby="dashboard-implementation-year-chart-title"
                  className="panel dashboard-data-chart-panel dashboard-pastel-panel dashboard-sector-tone-energy">
                  <DashboardPastelPanelHeading
                    id="dashboard-implementation-year-chart-title"
                    icon="clock"
                    title="TAHUN MULAI IMPLEMENTASI"
                    description="Rekap tahunan dari input tahun saja maupun tanggal lengkap."
                  />
                  {implementationYearRows.length ? (
                    <div className="dashboard-implementation-years-scroll">
                      <ul className="dashboard-implementation-year-bars">
                        {implementationYearRows.map((row) => (
                          <li key={row.year ?? "no-year"}
                            className={`dashboard-sector-tone-${row.year === null ? "neutral" : dashboardYearTone(row.year)}`}>
                            <strong>{numberFormat.format(row.selectedCount)}</strong>
                            <div className="dashboard-implementation-year-track"
                              role="img"
                              aria-label={`${row.year ?? "Belum diisi"}: ${numberFormat.format(row.selectedCount)} stakeholder`}>
                              <i style={{ height: `${(row.selectedCount / implementationYearMaximum) * 100}%` }} />
                            </div>
                            <span>{row.year ?? "Belum diisi"}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <p className="empty-state">Belum ada data tahun mulai implementasi untuk filter ini.</p>
                  )}
                  <p className="dashboard-data-chart-caption">
                    {showUnassigned
                      ? `${numberFormat.format(yearUnassignedCount)} stakeholder pada status terpilih belum memiliki tahun mulai implementasi.`
                      : "Aktifkan 'Tampilkan belum ditetapkan' untuk melihat jumlah stakeholder tanpa tahun mulai implementasi."}
                    {" "}Nilai kosong tidak diberi tahun buatan.
                  </p>
                </section>
              </section>

              <DashboardYearClassificationChart
                stakeholder={stakeholder}
                selectedStatuses={selectedStatusSet}
                showUnassigned={showUnassigned}
                showZero={showZero}
              />

              {visibleMonitoringPanels.length ? (
              <section aria-label="Monitoring implementasi berdasarkan status" className="dashboard-monitoring">
                {visibleMonitoringPanels.map(({ status, title, tone }) => {
                  const count = statusCounts.get(status) ?? 0;
                  const rows = visibleDashboardSectorStatusRows(visibleSectors, sectorCounts, status, showZero);
                  const maximum = Math.max(1, ...rows.map(({ statusCount }) => statusCount));
                  return (
                    <section aria-labelledby={`dashboard-monitor-${status}`} className={`panel dashboard-monitor-panel ${tone}`} key={status}>
                      <div className="panel-head">
                        <div className="dashboard-monitor-heading">
                          <span className="dashboard-monitor-heading-icon"><Icon name={statusIcons[status]} /></span>
                          <div className="dashboard-monitor-heading-copy">
                            <h2 id={`dashboard-monitor-${status}`}>{title}</h2>
                            <p>{monitoringDescriptions[status]}</p>
                          </div>
                        </div>
                      </div>
                      <div className="dashboard-monitor-kpi-row">
                        <strong className="dashboard-monitor-kpi">{numberFormat.format(count)}</strong>
                        <span>{monitoringCountLabels[status]}</span>
                      </div>
                      <ul className="dashboard-monitor-bars">
                        {rows.length ? rows.map((sector) => {
                          const sectorCount = sector.statusCount;
                          return (
                            <li className={`dashboard-sector-tone-${getSectorTone(sector.sector_code, sector.sector_name, sector.badge_tone)}`} key={sector.sector_id ?? sector.sector_code}>
                              <Link
                                aria-label={`Lihat ${numberFormat.format(sectorCount)} stakeholder status ${stakeholderStatusLabels[status]} pada sektor ${sector.sector_name}`}
                                href={stakeholderHref({ sectorId: sector.sector_id, status })}
                              >
                                <span className="dashboard-monitor-sector-name">
                                  <span className="dashboard-sector-glyph"><Icon name={dashboardSectorIcons[getSectorTone(sector.sector_code, sector.sector_name)]} /></span>
                                  <span className="dashboard-monitor-sector-label">{sector.sector_name}</span>
                                </span>
                                <i aria-hidden="true"><b style={{ width: `${(sectorCount / maximum) * 100}%` }} /></i>
                                <strong>{numberFormat.format(sectorCount)}</strong>
                              </Link>
                            </li>
                          );
                        }) : (
                          <li className="dashboard-chart-empty">Tidak ada data untuk kombinasi filter ini.</li>
                        )}
                      </ul>
                    </section>
                  );
                })}
              </section>
              ) : null}
            </>
          ) : (
            <section aria-live="polite" className="panel dashboard-locked">
              <h2>Analitik Stakeholder tidak tersedia</h2>
              <p>Data Stakeholder memerlukan permission <code>stakeholders:read</code>.</p>
            </section>
          )) : null}

          {view === "internal" ? (
          <>
            <section aria-label="Akses cepat modul internal" className="dashboard-internal-shortcuts">
              {internalModules.map(({ title, description, href, icon }) => (
                <Link className="dashboard-internal-shortcut" href={href} key={href}>
                  <span className="dashboard-internal-shortcut-icon"><Icon name={icon} /></span>
                  <span>
                    <strong>{title}</strong>
                    <small>{description}</small>
                  </span>
                  <Icon name="arrow-right" />
                </Link>
              ))}
            </section>
          <section aria-label="Ringkasan operasional" className="dashboard-operations">
            <section aria-labelledby="dashboard-agenda-title" className="panel dashboard-operation-panel">
              <div className="panel-head">
                <div className="panel-head-left">
                  <span className="panel-icon amber"><Icon name="activity" /></span>
                  <div>
                    <h2 id="dashboard-agenda-title">AGENDA KEGIATAN TERDEKAT</h2>
                    <p>Maksimal 5 kegiatan mendatang, waktu WIB.</p>
                  </div>
                </div>
                <Link className="panel-link" href="/activities">Semua kegiatan</Link>
              </div>
              {summary.activities === null ? (
                <p className="dashboard-permission-note">Agenda memerlukan permission <code>activities:read</code>.</p>
              ) : summary.activities.upcoming.length ? (
                <ol className="dashboard-agenda-list">
                  {summary.activities.upcoming.map((activity) => (
                    <li key={activity.id}>
                      <Link href={`/activities/${encodeURIComponent(activity.id)}`}>
                        <strong>{activity.title}</strong>
                        <span>
                          {formatJakartaDateTime(activity.starts_at)}
                          {activity.ends_at
                            ? ` – ${formatJakartaDateTime(activity.ends_at)}`
                            : ""}
                        </span>
                        <span>PIC: {activity.pic_name ?? "Belum ditentukan"}</span>
                        <span className={`status-chip dashboard-agenda-status activity-status-${activity.status.toLowerCase()}`}>
                          {activityStatusLabel(activity.status)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="empty-state dashboard-operation-empty">Tidak ada agenda mendatang.</p>
              )}
            </section>

            <section aria-labelledby="dashboard-vm-title" className="panel dashboard-operation-panel">
              <div className="panel-head">
                <div className="panel-head-left">
                  <span className="panel-icon cyan"><Icon name="layers" /></span>
                  <div>
                    <h2 id="dashboard-vm-title">RINGKASAN INVENTARIS VM</h2>
                    <p>Inventaris aset, bukan monitoring uptime real-time.</p>
                  </div>
                </div>
                <Link className="panel-link" href="/infrastructure">Inventaris</Link>
              </div>
              {summary.vm_inventory === null ? (
                <p className="dashboard-permission-note">Ringkasan memerlukan permission <code>vm-assets:read</code>.</p>
              ) : (
                <>
                  <div className="dashboard-vm-kpis">
                    <div><strong>{numberFormat.format(summary.vm_inventory.active_total)}</strong><span>VM aktif / Running</span></div>
                    <div><strong>{numberFormat.format(summary.vm_inventory.total)}</strong><span>Total non-arsip</span></div>
                  </div>
                  <div className="dashboard-vm-distributions">
                    <div>
                      <h3>Status</h3>
                      {vmStatuses.length ? <ul className="dashboard-ctis-label-bars dashboard-vm-bars">
                        {vmStatuses.map(({ status, count }) => (
                          <DashboardPastelBar key={status} name={vmStatusLabel(status)} count={count} maximum={summary.vm_inventory!.total} visual={dashboardVmStatusVisual(status)} unit="VM" />
                        ))}
                      </ul> : <span className="dashboard-vm-empty">Belum ada data.</span>}
                    </div>
                    <div>
                      <h3>Environment</h3>
                      {vmEnvironments.length ? <ul className="dashboard-ctis-label-bars dashboard-vm-bars">
                        {vmEnvironments.map(({ environment, count, label, badge_tone }) => (
                          <DashboardPastelBar key={environment ?? "unassigned"} name={label ?? (environment ? "Referensi tidak tersedia" : "Belum ditetapkan")} count={count} maximum={summary.vm_inventory!.total} visual={dashboardVmEnvironmentVisual(label, badge_tone)} unit="VM" />
                        ))}
                      </ul> : <span className="dashboard-vm-empty">Belum ada data.</span>}
                    </div>
                  </div>
                </>
              )}
            </section>
          </section>
          <section aria-labelledby="dashboard-recent-title" className="panel dashboard-internal-recent">
            <div className="panel-head">
              <div className="panel-head-left">
                <span className="panel-icon"><Icon name="activity" /></span>
                <div>
                  <h2 id="dashboard-recent-title">AKTIVITAS STAKEHOLDER TERBARU</h2>
                  <p>Jejak aktivitas operasional terbaru yang dapat diakses akun.</p>
                </div>
              </div>
            </div>
            {summary.recent_activity === null ? (
              <p className="dashboard-permission-note">Aktivitas terbaru memerlukan izin baca aktivitas stakeholder.</p>
            ) : summary.recent_activity.length ? (
              <ul className="dashboard-internal-recent-list">
                {summary.recent_activity.slice(0, 5).map((activity) => (
                  <li key={activity.id}>
                    <strong>{activity.stakeholder_name}</strong>
                    <span>{activity.description}</span>
                    <time dateTime={activity.created_at}>{formatDateTime(activity.created_at)}</time>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="empty-state dashboard-operation-empty">Belum ada aktivitas terbaru.</p>
            )}
          </section>
          </>
          ) : null}
        </>
      ) : null}

      {!loading && !error && summary ? (
        <footer className="dashboard-updated">
          <span>
            Data diperbarui: {summary.data_updated_at ? formatDateTime(summary.data_updated_at) : "belum ada rekaman yang tersedia"}
          </span>
          <span>
            Ringkasan dibuat: {formatDateTime(summary.generated_at)}
          </span>
        </footer>
      ) : null}
    </>
  );
}
