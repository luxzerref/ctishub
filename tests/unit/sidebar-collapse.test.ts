import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const shell = readFileSync(resolve("src/components/layout/app-shell.tsx"), "utf8");
const sidebar = readFileSync(resolve("src/components/layout/sidebar.tsx"), "utf8");
const css = readFileSync(resolve("src/app/globals.css"), "utf8");

describe("desktop sidebar collapse", () => {
  it("persists the collapsed state and does not collapse the mobile drawer", () => {
    expect(shell).toContain('SIDEBAR_COLLAPSED_KEY = "justctis.sidebar.collapsed"');
    expect(shell).toContain('window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY)');
    expect(shell).toContain('window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY');
    expect(shell).toContain("const desktopSidebarCollapsed = !isMobile && sidebarCollapsed");
    expect(shell).toContain('desktopSidebarCollapsed ? " sidebar-collapsed"');
    expect(shell).toContain("collapsed={desktopSidebarCollapsed}");
    expect(shell).toContain("onToggleCollapsed={toggleSidebarCollapsed}");
  });

  it("keeps navigation labels accessible when text is visually hidden", () => {
    expect(sidebar).toContain('aria-label={collapsed ? label : undefined}');
    expect(sidebar).toContain('title={collapsed ? label : undefined}');
    expect(sidebar).toContain('<span className="nav-text">{label}</span>');
    expect(sidebar).toContain('aria-label={collapsed ? "Perluas navigasi" : "Ciutkan navigasi"}');
    expect(sidebar).toContain('className="sidebar-collapse-toggle sidebar-brand-toggle"');
    expect(sidebar.indexOf("sidebar-brand-toggle")).toBeLessThan(sidebar.indexOf('<nav className="sidebar-nav"'));
    expect(sidebar).not.toContain('className="sidebar-display-toggle"');
    expect(sidebar).toContain("aria-expanded={!collapsed}");
    expect(sidebar).toContain('aria-current={activeHref === href ? "page" : undefined}');
    expect(sidebar).toContain('if (isMobile)');
    expect(sidebar).toContain("onClose()");
  });

  it("uses a desktop-only compact grid and preserves original mobile overlay", () => {
    expect(css).toContain(".app-shell.sidebar-collapsed{grid-template-columns:76px minmax(0,1fr);}");
    expect(css).toContain("@media(min-width:841px)");
    expect(css).toContain("@media(max-width:840px)");
    expect(css).toContain(".app-shell.sidebar-collapsed .nav-text,");
    expect(css).toContain(".app-shell.sidebar-collapsed .sidebar-nav{padding:50px 7px 8px;gap:7px;}");
    expect(css).toContain('top:calc(100% + 10px);');
    expect(css).toContain('height:68px;');
    expect(css).toContain('.app-shell .topbar {');
    expect(css).toContain('.app-shell .brand-area {');
    expect(css).toContain(".app-shell.sidebar-collapsed .sidebar-bottom{display:none;}");
    expect(shell).toContain("isMobile && drawerOpen");
  });
});
