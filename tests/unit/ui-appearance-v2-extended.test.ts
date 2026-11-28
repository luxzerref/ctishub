import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(path, "utf8");

describe("JUSTCTIS UI Design System V2.1 integration", () => {
  it("loads saved theme, accent and density before hydration without a theme flash", () => {
    const root = read("src/app/layout.tsx");
    expect(root).toContain('localStorage.getItem("justctis.theme")');
    expect(root).toContain('localStorage.getItem("justctis.accent")');
    expect(root).toContain('localStorage.getItem("justctis.density")');
    expect(root).toContain('["light","dark","system"]');
    expect(root).toContain("prefers-color-scheme: dark");
    expect(root).toContain("d.dataset.themePreference=t");
    expect(root).toContain("d.dataset.density=n");
    expect(root).toContain("d.dataset.accent=a");
  });

  it("keeps the original settings icon and sidebar collapse while adding live preferences", () => {
    const theme = read("src/components/theme/theme-controls.tsx");
    const bar = read("src/components/layout/topbar.tsx");
    const shell = read("src/components/layout/app-shell.tsx");
    expect(bar).toContain("<ThemeControls />");
    expect(bar).toContain("<LogoutButton />");
    expect(shell).toContain("SIDEBAR_COLLAPSED_KEY");
    expect(theme).toContain("window.matchMedia");
    expect(theme).toContain('media.addEventListener("change", onMediaChange)');
    expect(theme).toContain('window.addEventListener("storage", onStorage)');
    expect(theme).toContain('window.localStorage.removeItem(THEME_KEY)');
    expect(theme).toContain('window.localStorage.removeItem(ACCENT_KEY)');
    expect(theme).toContain('window.localStorage.removeItem(DENSITY_KEY)');
    expect(theme).toContain("applyAppearance(next,");
  });

  it("supports eight pastel nav colors and changes density across shared forms, tables and sidebar", () => {
    const css = read("src/app/globals.css");
    expect(css).toContain('data-accent="teal"');
    expect(css).toContain('data-accent="indigo"');
    expect(css).toContain('data-theme="light"][data-accent="teal"]');
    expect(css).toContain('data-theme="light"][data-accent="indigo"]');
    for (const density of ["compact", "normal", "comfortable"]) {
      expect(css).toContain('data-density="' + density + '"');
    }
    expect(css).toContain(".theme-accent-options");
    expect(css).toContain(".theme-density-group");
    expect(css).toContain("var(--ctis-density-row-block)");
    expect(css).toContain("var(--ctis-density-control)");
    expect(css).toContain("var(--ctis-density-nav)");
    expect(css).toContain(".ctis-form-panel");
    expect(css).toContain(".admin-edit-form");
    expect(css).toContain(".stakeholder-pagination");
    expect(css).toContain(".data-table,.admin-table");
    expect(css).toContain("prefers-reduced-motion");
  });

  it("does not reinterpret protected actions or stakeholder status as a user's menu color", () => {
    const css = read("src/app/globals.css");
    const actions = read("src/components/ui/ctis-actions.tsx");
    expect(css).toContain("--ctis-save-bg");
    expect(css).toContain("--ctis-edit-bg");
    expect(css).toContain("--ctis-danger-bg");
    expect(css).toContain(".ctis-action--danger");
    expect(css).toContain("var(--ctis-danger-bg)");
    expect(css).toContain("var(--menu-accent)");
    expect(actions).toContain('type = "button"');
    expect(actions).toContain("disabled={disabled || busy}");
    const icon = read("src/components/ui/icon.tsx");
    expect(icon).toContain('moon: "');
    expect(icon).toContain('sun: "');
  });
});
