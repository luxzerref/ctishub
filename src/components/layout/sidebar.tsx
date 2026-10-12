"use client";

import { Fragment } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { Icon } from "@/components/ui/icon";
import { getActiveNavigationHref, navigationGroups } from "@/config/navigation";

export function Sidebar() {
  const pathname = usePathname();
  const activeHref = getActiveNavigationHref(pathname);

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
        {navigationGroups.map((group, groupIndex) => (
          <Fragment key={group.label}>
            <p className={`nav-label${groupIndex === 0 ? "" : " nav-divider"}`}>{group.label}</p>
            {group.items.map(({ href, icon, label }) => (
              <Link
                aria-current={activeHref === href ? "page" : undefined}
                className={`nav-item${activeHref === href ? " active" : ""}`}
                href={href}
                key={href}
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
