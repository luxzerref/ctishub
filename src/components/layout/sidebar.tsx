import Image from "next/image";

import { Icon } from "@/components/ui/icon";

const workspaceLinks = [
  ["Dashboard", "house"],
  ["Stakeholder", "users"],
  ["Kegiatan & Tim", "grid"],
  ["Dokumen & NDA", "file"],
] as const;

const operationsLinks = [
  ["Keuangan & Dinas", "chart"],
  ["Aset & Infrastruktur", "shield"],
  ["Pelaporan", "file"],
  ["Administrasi", "settings"],
] as const;

export function Sidebar() {
  return (
    <aside className="sidebar" aria-label="Navigasi utama CTIS">
      <div className="brand-area">
        <div className="brand-row">
          <span className="brand-symbol" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
            <i />
          </span>
          <div className="brand-name">
            CTIS <small>HUB</small>
          </div>
        </div>
        <div className="brand-build">
          V1.2 <span className="light-dot" /> INTERNAL WORKSPACE
        </div>
      </div>

      <nav className="sidebar-nav">
        <p className="nav-label">WORKSPACE</p>
        {workspaceLinks.map(([label, icon], index) => (
          <button
            aria-current={index === 0 ? "page" : undefined}
            className={`nav-item${index === 0 ? " active" : ""}`}
            key={label}
            type="button"
          >
            <Icon name={icon} />
            {label}
            {index === 0 ? <span className="nav-hotkey">01</span> : null}
          </button>
        ))}
        <p className="nav-label nav-divider">OPERATIONS</p>
        {operationsLinks.map(([label, icon]) => (
          <button className="nav-item" key={label} type="button">
            <Icon name={icon} />
            {label}
          </button>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <div className="pixel-vista" aria-label="Ilustrasi pixel cosmic CTIS">
          <Image alt="" fill priority sizes="244px" src="/assets/sidebar-world.svg" />
        </div>
        <div className="status-tile">
          <div>
            <span className="light-dot" />
            <strong> LOCAL PREVIEW READY</strong>
          </div>
          <div className="status-spark" aria-hidden="true">
            {Array.from({ length: 12 }, (_, index) => (
              <b key={index} />
            ))}
          </div>
          <span className="status-subtitle">CTIS UI / SYNTHETIC DATA</span>
        </div>
      </div>
    </aside>
  );
}
