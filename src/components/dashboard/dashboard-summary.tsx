"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import { Icon, type IconName } from "@/components/ui/icon";
import { SectionHero } from "@/components/layout/section-hero";
import { getSectorTone, type SectorTone } from "@/components/stakeholders/sector-badge";
import {
  visibleDashboardSectors,
  visibleDashboardSectorOptions,
  visibleDashboardSectorStatusRows,
} from "@/modules/dashboard/presentation";
import type { DashboardSummary as DashboardSummaryData } from "@/modules/dashboard/summary";
import { stakeholderStatuses, unassignedSectorFilter } from "@/modules/stakeholders/contract";
import { activityStatusLabels } from "@/modules/activities/contract";

type DashboardResponse = { data: DashboardSummaryData };
type StakeholderStatus = (typeof stakeholderStatuses)[number];

const numberFormat = new Intl.NumberFormat("id-ID");
const stakeholderStatusLabels: Record<StakeholderStatus, string> = {
  active: "Aktif",
  expired: "Kadaluwarsa",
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
];
const statusIcons: Record<StakeholderStatus, IconName> = {
  active: "check-circle", in_progress: "refresh-cw", queued: "layers",
  interested: "star", expired: "clock",
};
const sectorIcons: Record<SectorTone, IconName> = {
  government: "building", energy: "zap", transport: "train",
  finance: "landmark", health: "heart-pulse", ict: "monitor",
  food: "wheat", defense: "shield", neutral: "ellipsis",
};
const monitoringCountLabels: Record<StakeholderStatus, string> = {
  active: "Stakeholder Aktif", in_progress: "Stakeholder Proses",
  queued: "Stakeholder Antrian", interested: "Stakeholder Minat",
  expired: "Stakeholder Kadaluwarsa",
};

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

export function DashboardSummary() {
  const [summary, setSummary] = useState<DashboardSummaryData | null>(null);
  const [sectorFilter, setSectorFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [showUnassigned, setShowUnassigned] = useState(false);
  const [showZero, setShowZero] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);

  const load = useCallback(async (signal: AbortSignal) => {
    setLoading(true);
    setError(false);
    const params = new URLSearchParams();
    if (sectorFilter) params.set("sector_id", sectorFilter);
    if (statusFilter) params.set("stakeholder_status", statusFilter);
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
  }, [sectorFilter, statusFilter]);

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
  const visibleStatusCards = statusCards.filter(({ status }) => showZero || (statusCounts.get(status) ?? 0) > 0);
  const visibleMonitoringPanels = monitoringPanels.filter(({ status }) => showZero || (statusCounts.get(status) ?? 0) > 0);
  const unassignedCount = stakeholder?.by_sector.find(({ sector_id }) => sector_id === null)?.count ?? 0;
  const sectorMaximum = Math.max(1, ...visibleSectors.map(({ count }) => count));
  const vmStatuses = summary?.vm_inventory?.by_status.filter(({ count }) => showZero || count > 0) ?? [];
  const vmEnvironments = summary?.vm_inventory?.by_environment.filter(({ environment, count }) =>
    (showZero || count > 0) && (showUnassigned || Boolean(environment?.trim())),
  ) ?? [];

  return (
    <>
      <SectionHero
        eyebrow="CTIS DASHBOARD"
        title="RINGKASAN CTIS"
        description="Statistik operasional dari basis data, mengikuti izin akun."
      />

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
        <label>
          <span>Status Stakeholder</span>
          <select
            disabled={!summary?.stakeholders}
            onChange={(event) => setStatusFilter(event.target.value)}
            value={statusFilter}
          >
            <option value="">Semua status</option>
            {stakeholderStatuses.map((status) => (
              <option key={status} value={status}>{stakeholderStatusLabels[status]}</option>
            ))}
          </select>
        </label>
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
            setStatusFilter("");
            setShowUnassigned(false);
            setShowZero(false);
          }}
          type="button"
        >
          Reset filter
        </button>
      </section>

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
          {stakeholder ? (
            <>
              <section aria-label="Executive overview stakeholder" className="dashboard-executive">
                <section aria-labelledby="dashboard-stakeholder-total-title" className="panel dashboard-executive-panel dashboard-summary-panel">
                  <div className="panel-head">
                    <div className="panel-head-left">
                      <span className="panel-icon"><Icon name="users" /></span>
                      <div>
                        <h2 id="dashboard-stakeholder-total-title">JUMLAH STAKEHOLDER</h2>
                        <p>Record non-arsip dalam scope izin akun.</p>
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
                  <p className="dashboard-semantics-note">
                    Status Aktif mengikuti nilai database dan tidak menyatakan Selesai Implementasi.
                    Kriteria progres resmi menunggu SOP-001.
                    {!showUnassigned && unassignedCount > 0 ? (
                      <span className="dashboard-hidden-count"> Total tetap mencakup {numberFormat.format(unassignedCount)} stakeholder tanpa sektor; aktifkan opsi tampilkan belum ditetapkan untuk melihat rinciannya.</span>
                    ) : null}
                  </p>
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
                        <p>Nama sektor mengikuti master data; diurutkan dari jumlah terbesar.</p>
                      </div>
                    </div>
                  </div>
                  {visibleSectors.length ? (
                    <ul className="dashboard-sector-bars">
                      {visibleSectors.map((sector) => {
                        return (
                          <li className={`dashboard-sector-tone-${getSectorTone(sector.sector_code, sector.sector_name)}`} key={sector.sector_id ?? sector.sector_code}>
                            <Link
                              aria-label={`Lihat ${numberFormat.format(sector.count)} stakeholder pada sektor ${sector.sector_name}`}
                              href={stakeholderHref({ sectorId: sector.sector_id })}
                            >
                              <span className="dashboard-sector-name">
                                <span className="dashboard-sector-glyph">
                                  <Icon name={sectorIcons[getSectorTone(sector.sector_code, sector.sector_name)]} />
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

              {visibleMonitoringPanels.length ? (
              <section aria-label="Monitoring implementasi berdasarkan status" className="dashboard-monitoring">
                {visibleMonitoringPanels.map(({ status, title, tone }) => {
                  const count = statusCounts.get(status) ?? 0;
                  const rows = visibleDashboardSectorStatusRows(visibleSectors, sectorCounts, status, showZero);
                  const maximum = Math.max(1, ...rows.map(({ statusCount }) => statusCount));
                  const leading = [...rows].sort((left, right) => right.statusCount - left.statusCount)[0];
                  return (
                    <section aria-labelledby={`dashboard-monitor-${status}`} className={`panel dashboard-monitor-panel ${tone}`} key={status}>
                      <div className="panel-head">
                        <div className="dashboard-monitor-heading">
                          <span className="dashboard-monitor-heading-icon"><Icon name={statusIcons[status]} /></span>
                          <div className="dashboard-monitor-heading-copy">
                            <h2 id={`dashboard-monitor-${status}`}>{title}</h2>
                            <p>{status === "active" ? "Status database Aktif; bukan kesimpulan penyelesaian SOP." : `Status database ${stakeholderStatusLabels[status]}.`}</p>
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
                            <li className={`dashboard-sector-tone-${getSectorTone(sector.sector_code, sector.sector_name)}`} key={sector.sector_id ?? sector.sector_code}>
                              <Link
                                aria-label={`Lihat ${numberFormat.format(sectorCount)} stakeholder status ${stakeholderStatusLabels[status]} pada sektor ${sector.sector_name}`}
                                href={stakeholderHref({ sectorId: sector.sector_id, status })}
                              >
                                <span className="dashboard-monitor-sector-name">
                                  <span className="dashboard-sector-glyph"><Icon name={sectorIcons[getSectorTone(sector.sector_code, sector.sector_name)]} /></span>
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
                      {rows.length > 0 && rows.length <= 4 && count > 0 && leading ? (
                        <div className="dashboard-monitor-insight">
                          <span className="dashboard-monitor-insight-eyebrow">SOROTAN SEKTOR</span>
                          <strong>{leading.sector_name}</strong>
                          <div className="dashboard-monitor-insight-detail">
                            <span>{numberFormat.format(leading.statusCount)} dari {numberFormat.format(count)} stakeholder</span>
                            <b>{Math.round((leading.statusCount / count) * 100)}%</b>
                          </div>
                          <span aria-hidden="true" className="dashboard-monitor-insight-track">
                            <i style={{ width: `${(leading.statusCount / count) * 100}%` }} />
                          </span>
                        </div>
                      ) : null}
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
          )}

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
                          {formatDateTime(activity.starts_at)}
                          {new Date(activity.starts_at).getTime() !== new Date(activity.ends_at).getTime()
                            ? ` – ${formatDateTime(activity.ends_at)}`
                            : ""}
                        </span>
                        <span>PIC: {activity.pic_name}</span>
                        <span className="dashboard-agenda-status">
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
                    <div><strong>{numberFormat.format(summary.vm_inventory.active_total)}</strong><span>VM aktif</span></div>
                    <div><strong>{numberFormat.format(summary.vm_inventory.total)}</strong><span>Total non-arsip</span></div>
                  </div>
                  <div className="dashboard-vm-distributions">
                    <div>
                      <h3>Status</h3>
                      {vmStatuses.length ? vmStatuses.map(({ status, count }) => (
                        <p key={status}><span>{status === "active" ? "Aktif" : status}</span><strong>{numberFormat.format(count)}</strong></p>
                      )) : <span className="dashboard-vm-empty">Belum ada data.</span>}
                    </div>
                    <div>
                      <h3>Environment</h3>
                      {vmEnvironments.length ? vmEnvironments.map(({ environment, count }) => (
                        <p key={environment ?? "unassigned"}><span>{environment ?? "Belum ditetapkan"}</span><strong>{numberFormat.format(count)}</strong></p>
                      )) : <span className="dashboard-vm-empty">Belum ada data.</span>}
                    </div>
                  </div>
                </>
              )}
            </section>
          </section>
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
