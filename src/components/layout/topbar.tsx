import Image from "next/image";

import { Icon } from "@/components/ui/icon";

export function Topbar() {
  return (
    <header className="topbar">
      <button aria-label="Buka navigasi" className="icon-button mobile-menu" type="button">
        <Icon name="menu" />
      </button>
      <div className="top-search-wrap">
        <label className="top-search">
          <Icon name="search" />
          <input aria-label="Cari di CTIS" placeholder="Cari stakeholder, kegiatan, atau dokumen..." type="search" />
          <kbd>CTRL K</kbd>
        </label>
      </div>
      <div className="topbar-actions">
        <div className="top-time">
          <span className="top-time-day">CTIS MANAGEMENT</span>
          <strong>PREVIEW</strong>
        </div>
        <div className="system-pill">
          <span className="light-dot" />
          <span>
            <strong>LOCAL READY</strong>
            <small>UI PREVIEW <b>|</b> DEMO</small>
          </span>
          <span className="pulse-bars" aria-hidden="true">
            {Array.from({ length: 5 }, (_, index) => (
              <i key={index} />
            ))}
          </span>
        </div>
        <button aria-label="Pemberitahuan" className="icon-button notification-button" type="button">
          <Icon name="bell" />
          <b className="notification-indicator" />
        </button>
        <button className="profile-button" type="button">
          <Image alt="Avatar pengguna demo" height={33} src="/assets/avatar-1.svg" width={33} />
          <span>
            <strong>CTIS Operator</strong>
            <small>Preview Workspace</small>
          </span>
          <Icon name="chevron-down" />
        </button>
      </div>
    </header>
  );
}
