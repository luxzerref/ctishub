import Image from "next/image";

import { MetricCard } from "@/components/dashboard/metric-card";
import { PreviewChart } from "@/components/dashboard/preview-chart";
import { Icon } from "@/components/ui/icon";

const alerts = [
  ["info", "UI preview menggunakan fixture sintetis", "BARU"],
  ["medium", "Workflow CTIS menunggu SOP-001", "OPEN"],
  ["resolved", "Visual assets lokal tersedia", "READY"],
] as const;

const activity = [
  ["avatar-2.svg", "Preview CTIS", "Komponen dashboard siap untuk integrasi API", "SEKARANG"],
  ["avatar-3.svg", "Design System", "Token Cosmic Pixel dimigrasikan", "DEMO"],
  ["avatar-4.svg", "Data Layer", "Tidak terhubung pada CTIS-012", "OFFLINE"],
] as const;

const crew = [
  ["avatar-5.svg", "UI Foundation", "Online", "FE"],
  ["avatar-6.svg", "API Contract", "Pending", "BE"],
  ["avatar-7.svg", "Security Review", "Pending", "SEC"],
] as const;

function PanelHeader({ icon, title, tone = "" }: { icon: "activity" | "bell" | "chart" | "target" | "users" | "zap"; title: string; tone?: string }) {
  return (
    <div className="panel-head">
      <div className="panel-head-left">
        <span className={`panel-icon${tone ? ` ${tone}` : ""}`}>
          <Icon name={icon} />
        </span>
        <h2>{title}</h2>
      </div>
      <button className="panel-link" type="button">
        VIEW ALL <Icon name="arrow-right" />
      </button>
    </div>
  );
}

export function VisualPreview() {
  return (
    <>
      <section className="hero">
        <div className="hero-art" aria-hidden="true">
          <Image alt="" fill priority sizes="(max-width: 840px) 100vw, 71vw" src="/assets/cosmic-city.svg" />
        </div>
        <div className="hero-copy">
          <div className="eyebrow">
            <span>{"//"}</span> CTIS DASHBOARD
          </div>
          <h1>MISSION CONTROL</h1>
          <p>VISUAL PREVIEW &nbsp; / &nbsp; SYNTHETIC FIXTURES &nbsp; / &nbsp; NO LIVE DATA</p>
        </div>
        <div className="hero-slogan">
          ONE TEAM.
          <br />
          CLEARER OPERATIONS.
        </div>
      </section>

      <section aria-label="Ringkasan dashboard" className="kpi-grid">
        <MetricCard icon="users" label="TOTAL STAKEHOLDER" tone="purple" />
        <MetricCard icon="chart" label="PROGRESS WORKFLOW" tone="mint" />
        <MetricCard icon="target" label="KEGIATAN MENDATANG" tone="cyan" />
        <MetricCard icon="layers" label="NDA & DOKUMEN" tone="pink" />
      </section>

      <div className="dashboard-middle">
        <section className="panel chart-panel">
          <div className="panel-head">
            <div className="panel-head-left">
              <span className="panel-icon">
                <Icon name="chart" />
              </span>
              <div>
                <h2>AKTIVITAS CTIS</h2>
                <p>Preview bentuk grafik QUESTBOARD; bukan metrik operasional.</p>
              </div>
            </div>
            <div className="panel-head-actions">
              <button className="pill-select" type="button">LAST 7 DAYS</button>
              <button className="pill-select" type="button">ALL SCOPE</button>
            </div>
          </div>
          <div className="chart-legend">
            <span><i className="legend-purple" />Fixture A</span>
            <span><i className="legend-mint" />Fixture B</span>
            <span><i className="legend-cyan" />Preview Signal</span>
          </div>
          <div className="chart-canvas"><PreviewChart /></div>
          <div className="chart-caption">VISUAL SERIES / MENUNGGU KONTRAK API DASHBOARD</div>
        </section>

        <div className="side-stack">
          <section className="panel quick-panel">
            <PanelHeader icon="zap" title="QUICK ACTIONS" tone="mint" />
            <div className="quick-grid">
              {[
                ["Stakeholder", "Direct link table", "users", ""],
                ["Kegiatan", "Rencana & kalender", "grid", "cyan"],
                ["Dokumen", "NDA & persuratan", "file", "mint"],
                ["Pelaporan", "Ekspor berizin", "chart", "pink"],
              ].map(([title, description, icon, tone]) => (
                <button className="quick-action" key={title} type="button">
                  <span className={`quick-icon ${tone}`}><Icon name={icon as "chart" | "file" | "grid" | "users"} /></span>
                  <span className="quick-text"><strong>{title}</strong><small>{description}</small></span>
                  <Icon name="chevron-right" />
                </button>
              ))}
            </div>
          </section>

          <section className="panel alert-panel">
            <PanelHeader icon="bell" title="PREVIEW NOTES" tone="pink" />
            <div className="alert-list">
              {alerts.map(([level, message, time]) => (
                <div className="alert-row" key={message}>
                  <span className={`severity-dot ${level}`} />
                  <span className={`severity-badge ${level}`}>{level.toUpperCase()}</span>
                  <span className="alert-message">{message}</span>
                  <time className="alert-time">{time}</time>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>

      <div className="dashboard-bottom">
        <section className="panel map-panel">
          <PanelHeader icon="target" title="SYSTEM MAP" tone="mint" />
          <div className="map-box">
            <Image alt="Diagram jaringan ilustratif untuk visual preview" fill sizes="33vw" src="/assets/system-map.svg" />
            <div className="map-hint">CTIS PREVIEW<small>NO LIVE TELEMETRY</small></div>
          </div>
          <div className="map-legend">
            <span><i className="severity-dot resolved" />Ready</span>
            <span><i className="severity-dot medium" />Pending</span>
            <span><i className="severity-dot info" />Fixture</span>
          </div>
        </section>

        <section className="panel activity-panel">
          <PanelHeader icon="activity" title="RECENT ACTIVITY" tone="cyan" />
          <div className="feed-list">
            {activity.map(([avatar, name, detail, time]) => (
              <div className="feed-item" key={name}>
                <Image alt="" height={29} src={`/assets/${avatar}`} width={29} />
                <div className="feed-text"><strong>{name}</strong><small>{detail}</small></div>
                <time>{time}</time>
              </div>
            ))}
          </div>
        </section>

        <section className="panel team-panel">
          <PanelHeader icon="users" title="WORKSTREAM STATUS" tone="mint" />
          <div className="team-list">
            {crew.map(([avatar, name, status, role]) => (
              <div className="team-person" key={name}>
                <Image alt="" height={29} src={`/assets/${avatar}`} width={29} />
                <div className="person-info"><strong>{name}</strong><small><span style={{ color: status === "Online" ? "var(--mint)" : "var(--yellow)" }}>●</span> {status}</small></div>
                <span className={`person-role${role === "FE" ? " dev" : ""}`}>{role}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <p className="demo-note"><Icon name="file" /> CTIS-012 VISUAL MIGRATION / ORIGINAL QUESTBOARD ASSETS / SYNTHETIC PREVIEW</p>
    </>
  );
}
