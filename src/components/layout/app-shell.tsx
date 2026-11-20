"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";

const SIDEBAR_COLLAPSED_KEY = "justctis.sidebar.collapsed";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [isMobile, setIsMobile] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const previousPathname = useRef(pathname);
  const drawerOpenRef = useRef(drawerOpen);
  drawerOpenRef.current = drawerOpen;
  const modalBackgroundInert = isMobile && drawerOpen;

  const closeDrawer = useCallback(() => {
    restoreFocus.current = true;
    setDrawerOpen(false);
  }, []);

  useEffect(() => {
    try {
      setSidebarCollapsed(window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1");
    } catch {
      // Use the expanded sidebar when browser persistence is unavailable.
    }
  }, []);

  const toggleSidebarCollapsed = () => {
    const next = !sidebarCollapsed;
    setSidebarCollapsed(next);
    try {
      window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? "1" : "0");
    } catch {
      // The toggle stays usable without local storage.
    }
  };
  const desktopSidebarCollapsed = !isMobile && sidebarCollapsed;

  useEffect(() => {
    const mediaQuery = window.matchMedia("(max-width: 840px)");
    const updateViewport = () => {
      const mobile = mediaQuery.matches;
      setIsMobile(mobile);
      if (!mobile && drawerOpenRef.current) {
        restoreFocus.current = true;
        drawerOpenRef.current = false;
        setDrawerOpen(false);
      }
    };

    updateViewport();
    mediaQuery.addEventListener("change", updateViewport);
    return () => mediaQuery.removeEventListener("change", updateViewport);
  }, []);

  useEffect(() => {
    if (drawerOpen && isMobile) {
      sidebarRef.current?.querySelector<HTMLElement>("[data-drawer-close]")?.focus();
      return;
    }

    if (restoreFocus.current) {
      const menuButton = menuButtonRef.current;
      if (menuButton && menuButton.getClientRects().length > 0) {
        menuButton.focus();
      } else if (!isMobile) {
        sidebarRef.current
          ?.querySelector<HTMLElement>('[aria-current="page"]')
          ?.focus();
      }
      restoreFocus.current = false;
    }
  }, [drawerOpen, isMobile]);

  useEffect(() => {
    if (!drawerOpen || !isMobile) {
      return;
    }

    const sidebar = sidebarRef.current;
    if (!sidebar) {
      return;
    }

    const getFocusableElements = () =>
      Array.from(
        sidebar.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.getClientRects().length > 0);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeDrawer();
        return;
      }

      if (event.key !== "Tab") {
        return;
      }

      const focusableElements = getFocusableElements();
      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];

      if (!firstElement || !lastElement) {
        event.preventDefault();
      } else if (event.shiftKey && (document.activeElement === firstElement || !sidebar.contains(document.activeElement))) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && (document.activeElement === lastElement || !sidebar.contains(document.activeElement))) {
        event.preventDefault();
        firstElement.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [closeDrawer, drawerOpen, isMobile]);

  useEffect(() => {
    if (!drawerOpen || !isMobile) {
      return;
    }

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [drawerOpen, isMobile]);

  useEffect(() => {
    if (previousPathname.current !== pathname) {
      previousPathname.current = pathname;
      if (drawerOpen) {
        closeDrawer();
      }
    }
  }, [drawerOpen, pathname, closeDrawer]);

  // Authentication has its own full-screen design. Keep the workspace
  // chrome (sidebar, topbar and breadcrumbs) out of the unauthenticated view.
  // All hooks remain unconditional so navigation between routes is safe.
  if (pathname === "/login") {
    return (
      <main className="login-route-main" id="main-content" tabIndex={-1}>
        {children}
      </main>
    );
  }

  return (
    <>
      <a className="skip-link" href="#main-content" inert={modalBackgroundInert}>
        Lewati navigasi ke konten utama
      </a>
      <div className="ambient ambient-1" aria-hidden="true" />
      <div className="ambient ambient-2" aria-hidden="true" />
      <div className={`app-shell${desktopSidebarCollapsed ? " sidebar-collapsed" : ""}`}>
        {isMobile && drawerOpen ? (
          <button
            aria-label="Tutup navigasi"
            className="mobile-overlay"
            onClick={closeDrawer}
            type="button"
          />
        ) : null}
        <Sidebar
          collapsed={desktopSidebarCollapsed}
          drawerOpen={drawerOpen}
          isMobile={isMobile}
          onClose={closeDrawer}
          onToggleCollapsed={toggleSidebarCollapsed}
          sidebarRef={sidebarRef}
        />
        <Topbar
          drawerOpen={drawerOpen}
          isMobile={isMobile}
          menuButtonRef={menuButtonRef}
          onMenuClick={() => (drawerOpen ? closeDrawer() : setDrawerOpen(true))}
        />
        <main
          className="main-content"
          id="main-content"
          inert={modalBackgroundInert}
          tabIndex={-1}
        >
          <Breadcrumbs pathname={pathname} />
          {children}
        </main>
      </div>
    </>
  );
}
