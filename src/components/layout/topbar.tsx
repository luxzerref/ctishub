import Image from "next/image";
import Link from "next/link";
import { useSession } from "next-auth/react";
import type { RefObject } from "react";

import { LogoutButton } from "@/components/auth/logout-button";
import { Icon } from "@/components/ui/icon";

type TopbarProps = {
  drawerOpen: boolean;
  isMobile: boolean;
  menuButtonRef: RefObject<HTMLButtonElement | null>;
  onMenuClick: () => void;
};

export function Topbar({ drawerOpen, isMobile, menuButtonRef, onMenuClick }: TopbarProps) {
  const { data: session, status } = useSession();

  return (
    <header className="topbar">
      <button
        aria-controls="mobile-navigation"
        aria-expanded={isMobile && drawerOpen}
        aria-label={drawerOpen ? "Tutup navigasi" : "Buka navigasi"}
        className="icon-button mobile-menu"
        onClick={onMenuClick}
        ref={menuButtonRef}
        type="button"
      >
        <Icon name="menu" />
      </button>
      <div className="top-search-wrap" inert={isMobile && drawerOpen}>
        <label className="top-search">
          <Icon name="search" />
          <input aria-label="Cari di CTIS" placeholder="Cari stakeholder, kegiatan, atau dokumen..." type="search" />
          <kbd>CTRL K</kbd>
        </label>
      </div>
      <div className="topbar-actions" inert={isMobile && drawerOpen}>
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
        {status === "authenticated" ? (
          <>
            <div className="profile-button" aria-label="Pengguna aktif">
              <Image alt="" height={33} src="/assets/avatar-1.svg" width={33} />
              <span>
                <strong>{session.user?.name ?? session.user?.email}</strong>
                <small>Akun CTIS</small>
              </span>
            </div>
            <LogoutButton />
          </>
        ) : (
          <Link className="profile-button" href="/login">
            <span>
              <strong>Masuk</strong>
              <small>Akun internal</small>
            </span>
            <Icon name="chevron-down" />
          </Link>
        )}
      </div>
    </header>
  );
}
