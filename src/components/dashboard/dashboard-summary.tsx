"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import type { DashboardSummary as DashboardSummaryData } from "@/modules/dashboard/summary";
import { Icon } from "@/components/ui/icon";

type DashboardResponse = { data: DashboardSummaryData };
const stakeholderStatusLabels: Record<string, string> = {
  active: "Aktif",
  expired: "Kadaluwarsa",
  in_progress: "Proses",
  queued: "Antrian",
  interested: "Minat",
};

function queryString(filters: { sectorId: string; stageId: string }): string {
  const params = new URLSearchParams();
  if (filters.sectorId) {
    params.set("sector_id", filters.sectorId);
  }
  if (filters.stageId) {
    params.set("stage_id", filters.stageId);
  }
  const query = params.toString();
  return query ? `?${query}` : "";
}

export function DashboardSummary() {
  const [summary, setSummary] = useState<DashboardSummaryData | null>(null);
  const [sectorFilter, setSectorFilter] = useState("");
  const [stageFilter, setStageFilter] = useState("");
  const [sectorOptions, setSectorOptions] = useState<NonNullable<DashboardSummaryData["stakeholders"]>["by_sector"]>([]);
  const [stageOptions, setStageOptions] = useState<
    Array<{ id: string; label: string; workflowName: string; version: string }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async (filters: { sectorId: string; stageId: string }) => {
    setLoading(true);
    setError(false);
    try {
      const response = await fetch(`/api/v1/dashboard/summary${queryString(filters)}`, {
        headers: { Accept: "application/json" },
      });
      if (!response.ok) {
        throw new Error("Dashboard data could not be loaded.");
      }
      const result = (await response.json()) as DashboardResponse;
      setSummary(result.data);
      if (result.data.stakeholders) {
        setSectorOptions((current) =>
          current.length ? current : result.data.stakeholders!.by_sector,
        );
        setStageOptions((current) =>
          current.length
            ? current
            : result.data.stakeholders!.workflow_progress.flatMap((workflow) =>
                workflow.stages.map((stage) => ({
                  id: stage.id,
                  label: stage.label,
                  workflowName: workflow.workflow_name,
                  version: workflow.workflow_version,
                })),
              ),
        );
      }
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load({ sectorId: sectorFilter, stageId: stageFilter });
  }, [load, sectorFilter, stageFilter]);

  const total = summary?.stakeholders?.total;
  const sectorMaximum = useMemo(
    () => Math.max(1, ...(summary?.stakeholders?.by_sector.map(({ count }) => count) ?? [])),
    [summary],
  );

  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><span>{"//"}</span> CTIS DASHBOARD</div>
          <h1>RINGKASAN CTIS</h1>
          <p>Statistik langsung dari basis data sesuai izin akun.</p>
        </div>
        <div className="hero-slogan">DATA FIRST.<br />SCOPE RESPECTED.</div>
      </section>

      <section aria-label="Filter dashboard" className="dashboard-filter-bar">
        <label>
          <span>Sektor</span>
          <select value={sectorFilter} onChange={(event) => setSectorFilter(event.target.value)}>
            <option value="">Semua sektor</option>
            {sectorOptions.map((sector) => (
              <option key={sector.sector_id ?? sector.sector_code} value={sector.sector_id ?? ""}>
                {sector.sector_name}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Progress demo/workflow</span>
          <select value={stageFilter} onChange={(event) => setStageFilter(event.target.value)}>
            <option value="">Semua tahap</option>
            {stageOptions.map((stage) => (
              <option key={stage.id} value={stage.id}>
                {stage.workflowName} ({stage.version}) — {stage.label}
              </option>
            ))}
          </select>
        </label>
        <button
          className="pill-select"
          onClick={() => {
            setSectorFilter("");
            setStageFilter("");
          }}
          type="button"
        >
          Reset filter
        </button>
      </section>

      {loading ? (
        <section aria-live="polite" className="panel" role="status">
          <p>Memuat ringkasan dari basis data…</p>
        </section>
      ) : error ? (
        <section aria-labelledby="dashboard-error-title" className="panel" role="alert">
          <div className="panel-head">
            <div><h2 id="dashboard-error-title">Ringkasan tidak tersedia</h2><p>Data belum dapat dimuat.</p></div>
            <button className="pill-select" onClick={() => void load({ sectorId: sectorFilter, stageId: stageFilter })} type="button">
              Coba lagi
            </button>
          </div>
        </section>
      ) : summary?.stakeholders ? (
        <>
          <section aria-label="Metrik stakeholder" className="kpi-grid">
            <article className="kpi-card">
              <span className="kpi-icon"><Icon name="users" /></span>
              <div className="kpi-text"><span className="kpi-label">STAKEHOLDER</span>
                <div className="kpi-value-row"><strong className="kpi-value">{total}</strong></div>
                <small className="dashboard-kpi-description">Record non-arsip dalam scope izin</small></div>
            </article>
            <article className="kpi-card">
              <span className="kpi-icon cyan"><Icon name="chart" /></span>
              <div className="kpi-text"><span className="kpi-label">SEKTOR</span>
                <div className="kpi-value-row"><strong className="kpi-value">{summary.stakeholders.by_sector.length}</strong></div>
                <small className="dashboard-kpi-description">Kelompok hasil filter saat ini</small></div>
            </article>
            <article className="kpi-card">
              <span className="kpi-icon mint"><Icon name="layers" /></span>
              <div className="kpi-text"><span className="kpi-label">WORKFLOW</span>
                <div className="kpi-value-row"><strong className="kpi-value">{summary.stakeholders.workflow_progress.length}</strong></div>
                <small className="dashboard-kpi-description">Workflow aktif yang dipublikasikan</small></div>
            </article>
            <article className="kpi-card">
              <span className="kpi-icon pink"><Icon name="activity" /></span>
              <div className="kpi-text"><span className="kpi-label">DIPERBARUI</span>
                <div className="kpi-value-row"><strong className="kpi-value dashboard-kpi-time">
                  {new Intl.DateTimeFormat("id-ID", { timeStyle: "short", timeZone: "Asia/Jakarta" }).format(
                    new Date(summary.generated_at),
                  )}
                </strong></div>
                <small className="dashboard-kpi-description">Waktu ditampilkan WIB</small></div>
            </article>
          </section>

          <div className="dashboard-middle">
            <section aria-labelledby="sector-summary-title" className="panel chart-panel">
              <div className="panel-head">
                <div className="panel-head-left">
                  <span className="panel-icon"><Icon name="chart" /></span>
                  <div><h2 id="sector-summary-title">STAKEHOLDER PER SEKTOR</h2><p>Jumlah record unik dari hasil filter.</p></div>
                </div>
              </div>
              {summary.stakeholders.by_sector.length ? (
                <ul className="dashboard-bar-list">
                  {summary.stakeholders.by_sector.map((sector) => (
                    <li key={sector.sector_id ?? sector.sector_code}>
                      <span>{sector.sector_name}</span>
                      <span className="dashboard-bar-track"><i style={{ width: `${(sector.count / sectorMaximum) * 100}%` }} /></span>
                      <strong>{sector.count}</strong>
                    </li>
                  ))}
                </ul>
              ) : <p className="empty-state">Tidak ada data pada filter ini.</p>}
            </section>

            <section aria-labelledby="workflow-summary-title" className="panel">
              <div className="panel-head">
                <div className="panel-head-left">
                  <span className="panel-icon"><Icon name="target" /></span>
                  <div><h2 id="workflow-summary-title">PROGRESS BERBASIS WORKFLOW</h2><p>Label dibaca dari versi workflow yang tersimpan.</p></div>
                </div>
              </div>
              {summary.stakeholders.workflow_progress.length ? (
                <div className="dashboard-workflows">
                  {summary.stakeholders.workflow_progress.map((workflow) => (
                    <section key={workflow.workflow_version_id}>
                      <h3>{workflow.workflow_name} <small>{workflow.workflow_version}</small></h3>
                      <ul>
                        {workflow.stages.map((stage) => (
                          <li key={stage.id}><span>{stage.label}</span><strong>{stage.stakeholder_count}</strong></li>
                        ))}
                        <li className="unmapped"><span>Unmapped / belum ditempatkan</span><strong>{workflow.unmapped_stakeholder_count}</strong></li>
                      </ul>
                    </section>
                  ))}
                </div>
              ) : <p className="empty-state">Belum ada workflow aktif yang dipublikasikan.</p>}
            </section>
          </div>

          <div className="dashboard-domain-summaries">
            <section aria-labelledby="dashboard-status-title" className="panel">
              <div className="panel-head">
                <div className="panel-head-left">
                  <span className="panel-icon"><Icon name="users" /></span>
                  <div><h2 id="dashboard-status-title">STATUS STAKEHOLDER</h2><p>Jumlah record aktif dalam scope saat ini.</p></div>
                </div>
              </div>
              {summary.stakeholders.by_status.length ? (
                <ul className="dashboard-status-list">
                  {summary.stakeholders.by_status.map(({ status, count }) => (
                    <li key={status}>
                      <span>{stakeholderStatusLabels[status] ?? status}</span>
                      <strong>{count}</strong>
                    </li>
                  ))}
                </ul>
              ) : <p className="empty-state">Belum ada status stakeholder.</p>}
            </section>

            <section aria-labelledby="dashboard-recent-activity-title" className="panel">
              <div className="panel-head">
                <div className="panel-head-left">
                  <span className="panel-icon cyan"><Icon name="activity" /></span>
                  <div><h2 id="dashboard-recent-activity-title">AKTIVITAS TERBARU</h2><p>Riwayat stakeholder sesuai izin akun.</p></div>
                </div>
              </div>
              {summary.recent_activity === null ? (
                <p className="dashboard-permission-note">Aktivitas memerlukan permission stakeholder-activity:read.</p>
              ) : summary.recent_activity.length ? (
                <ol className="dashboard-recent-activity">
                  {summary.recent_activity.map((item) => (
                    <li key={item.id}>
                      <strong>{item.stakeholder_name}</strong>
                      <span>{item.description}</span>
                      <time dateTime={item.created_at}>
                        {new Intl.DateTimeFormat("id-ID", {
                          dateStyle: "medium",
                          timeStyle: "short",
                          timeZone: "Asia/Jakarta",
                        }).format(new Date(item.created_at))}
                      </time>
                    </li>
                  ))}
                </ol>
              ) : <p className="empty-state">Belum ada aktivitas tercatat.</p>}
            </section>
          </div>

          <section aria-labelledby="unavailable-title" className="panel">
            <div className="panel-head"><div><h2 id="unavailable-title">METRIK BELUM TERSEDIA</h2>
              <p>Nilai yang tidak didukung skema saat ini tidak disimulasikan.</p></div></div>
            <ul className="dashboard-unavailable">
              {summary.unavailable_metrics.map((metric) => <li key={metric}>{metric}</li>)}
            </ul>
          </section>
        </>
      ) : (
        <section aria-live="polite" className="panel">
          <h2>Metrik Stakeholder tidak tersedia untuk akun ini</h2>
          <p>Dashboard memerlukan izin Stakeholder terpisah; data tidak ditampilkan tanpa izin tersebut.</p>
        </section>
      )}

      <p className="demo-note">
        <Icon name="file" /> {summary?.stakeholders?.workflow_progress.some(({ workflow_code }) => workflow_code.startsWith("DEMO-"))
          ? "Workflow DEMO ditandai sintetis dan bukan SOP resmi."
          : "Ringkasan mengikuti data dan izin yang tersedia."}
      </p>
    </>
  );
}
