import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const topbar = readFileSync(resolve("src/components/layout/topbar.tsx"), "utf8");
const css = readFileSync(resolve("src/app/globals.css"), "utf8");

describe("UI-A foundations and topbar ordering", () => {
  it("puts settings before logout, while keeping profile ahead of settings", () => {
    const profile = topbar.indexOf('className="profile-button" aria-label="Pengguna aktif"');
    const settings = topbar.indexOf("<ThemeControls />");
    const logout = topbar.indexOf("<LogoutButton />");
    const login = topbar.indexOf('className="profile-button" href="/login"');
    expect(profile).toBeGreaterThan(-1);
    expect(settings).toBeGreaterThan(profile);
    expect(logout).toBeGreaterThan(settings);
    expect(login).toBeGreaterThan(settings);
    expect(topbar.match(/<ThemeControls \/>/g)).toHaveLength(1);
    expect(topbar).toContain('const showAccount = status === "authenticated"');
    expect(topbar).toContain('{showAccount ? (');
    expect(topbar).toContain("<LogoutButton />");
  });

  it("defines a restrained color palette for actions on both themes", () => {
    expect(css).toContain("UI-A foundation (QA)");
    expect(css).toContain(':root[data-theme="dark"]');
    expect(css).toContain(':root[data-theme="light"]');
    for (const token of ["--ui-primary-bg", "--ui-secondary-bg", "--ui-danger-bg", "--ui-divider"]) {
      expect(css).toContain(token);
    }
    expect(css).toContain(".app-shell .action-button.secondary");
    expect(css).toContain(".app-shell .action-button.danger");
    expect(css).toContain(".app-shell .topbar-actions .logout-icon-button:hover");
    expect(css).toContain("@media(prefers-reduced-motion:reduce)");
  });

  it("keeps table separators aligned with the panel edges", () => {
    expect(css).toContain(".app-shell .stakeholder-panel .table-wrap {");
    expect(css).toContain("margin:0;");
    expect(css).toContain("width:100%;");
    expect(css).toContain(".app-shell .stakeholder-panel .stakeholder-pagination {");
    expect(css).toContain("border-top:1px solid var(--ui-divider);");
  });
});
