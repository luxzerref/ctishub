"use client";

import { Fragment } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { RefObject } from "react";

import { Icon } from "@/components/ui/icon";
import { getActiveNavigationHref, navigationGroups } from "@/config/navigation";

type SidebarProps = {
  drawerOpen: boolean;
  isMobile: boolean;
  onClose: () => void;
  sidebarRef: RefObject<HTMLElement | null>;
};

export function Sidebar({ drawerOpen, isMobile, onClose, sidebarRef }: SidebarProps) {
  const pathname = usePathname();
  const activeHref = getActiveNavigationHref(pathname);

  return (
    <aside
      aria-hidden={isMobile && !drawerOpen}
      aria-label="Navigasi utama CTIS"
      aria-modal={isMobile && drawerOpen ? true : undefined}
      className={`sidebar${isMobile && drawerOpen ? " open" : ""}`}
      id="mobile-navigation"
      inert={isMobile && !drawerOpen}
      ref={sidebarRef}
      role={isMobile && drawerOpen ? "dialog" : undefined}
    >
      <div className="brand-area">
        <div className="brand-row">
          <Image
            alt="Logo CTIS"
            className="brand-logo"
            height={46}
            priority
            src="/assets/justctis-shield.png"
            width={36}
          />
          <div className="brand-text">
            <div className="brand-name">JUST<span>CTIS</span> HUB</div>
            <div className="brand-build">V1.0 · CTIS INTEGRATED WORKSPACE</div>
          </div>
        </div>
        <button
          aria-label="Tutup navigasi"
          className="icon-button sidebar-close"
          data-drawer-close
          onClick={onClose}
          type="button"
        >
          <Icon name="chevron-right" />
        </button>
      </div>

      <nav className="sidebar-nav">
        {navigationGroups.map((group, groupIndex) => (
          <Fragment key={group.label}>
            <p className={`nav-label${groupIndex === 0 ? "" : " nav-divider"}`}>{group.label}</p>
            {group.items.map(({ href, icon, label }) => (
              <Link
                aria-current={activeHref === href ? "page" : undefined}
                className={`nav-item${activeHref === href ? " active" : ""}`}
                href={href}
                key={href}
                onClick={() => {
                  if (isMobile) {
                    onClose();
                  }
                }}
              >
                <Icon name={icon} />
                {label}
                {href === "/dashboard" ? <span className="nav-hotkey">01</span> : null}
              </Link>
            ))}
          </Fragment>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <div className="pixel-vista" aria-label="Ilustrasi kota digital CTIS, sama seperti halaman login">
          <Image alt="" fill priority sizes="244px" src="/assets/login-cityscape.svg" />
        </div>
        <div className="status-tile">
          <div>
            <span className="light-dot" />
            <strong> JUSTCTIS DEMO</strong>
          </div>
          <div className="status-spark" aria-hidden="true">
            {Array.from({ length: 12 }, (_, index) => (
              <b key={index} />
            ))}
          </div>
          <span className="status-subtitle">LOCAL READY / DEMO</span>
        </div>
      </div>
    </aside>
  );
}
