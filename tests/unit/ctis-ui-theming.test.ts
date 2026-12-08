import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { CtisActionLink, CtisButton, CtisFormSection } from "@/components/ui/ctis-actions";

const read = (path: string) => readFileSync(path, "utf8");

describe("JUSTCTIS UI Design System V2: theme and menu accent", () => {
  it("uses semantic buttons with icons and safe default type in both themes", () => {
    const save = renderToStaticMarkup(createElement(CtisButton,
      { intent: "save", icon: "check-circle", type: "submit" } as Parameters<typeof CtisButton>[0], "Simpan"));
    expect(save).toContain('type="submit"');
    expect(save).toContain("ctis-action--save");
    expect(save).toContain("ctis-action");
    expect(save).toContain("Simpan");
    expect(save).toContain('class="ui-icon"');

    const neutral = renderToStaticMarkup(createElement(CtisButton, {} as Parameters<typeof CtisButton>[0], "Batal"));
    expect(neutral).toContain("ctis-action--neutral");
    expect(neutral).toContain('type="button"');

    const deleting = renderToStaticMarkup(createElement(CtisButton, {
      intent: "danger", icon: "trash", disabled: true,
    } as Parameters<typeof CtisButton>[0], "Hapus"));
    expect(deleting).toContain("ctis-action--danger");
    expect(deleting).toContain("disabled");
  });

  it("exposes loading state without triggering a second submit", () => {
    const busy = renderToStaticMarkup(createElement(CtisButton,
      { busy: true, type: "submit", intent: "save" } as Parameters<typeof CtisButton>[0], "Menyimpan…"));
    expect(busy).toContain('aria-busy="true"');
    expect(busy).toContain("disabled");
    expect(busy).toContain("ctis-action-spinner");
    expect(busy).toContain("Menyimpan");
  });

  it("retains native download links and consistent form section labels", () => {
    const link = renderToStaticMarkup(createElement(CtisActionLink,
      { href: "/api/v1/stakeholders/import/template?format=xlsx",
        intent: "view", icon: "download" } as Parameters<typeof CtisActionLink>[0], "Unduh XLSX"));
    expect(link).toContain("ctis-action--view");
    expect(link).toContain('href="/api/v1/stakeholders/import/template?format=xlsx"');
    expect(link).toContain("Unduh XLSX");

    const section = renderToStaticMarkup(createElement(CtisFormSection,
      { title: "Identitas Organisasi", icon: "building",
        description: "Data dasar untuk direktori." }));
    expect(section).toContain("ctis-form-section-icon");
    expect(section).toContain("Identitas Organisasi");
  });

  it("preserves old appearance keys while adding system, density and eight menu accents", () => {
    const theme = read("src/components/theme/theme-controls.tsx");
    const preferences = read("src/components/theme/appearance-preferences.ts");
    const layout = read("src/app/layout.tsx");
    expect(preferences).toContain('THEME_KEY = "justctis.theme"');
    expect(preferences).toContain('ACCENT_KEY = "justctis.accent"');
    expect(preferences).toContain('DENSITY_KEY = "justctis.density"');
    for (const accent of ["sage", "sky", "lavender", "rose", "peach", "mint", "teal", "indigo"]) {
      expect(preferences).toContain(`value: "${accent}"`);
      expect(layout).toContain(`"${accent}"`);
    }
    expect(preferences).toContain('"light" | "dark" | "system"');
    expect(theme).toContain('aria-label="Pratinjau tema dan warna aksen"');
    expect(theme).toContain("Warna Simpan");
    expect(theme).toContain('aria-label="Kepadatan tampilan"');
    expect(layout).toContain('d.dataset.theme=t==="system"');
    expect(layout).toContain("d.dataset.density=n");
  });

  it("colors form focus by menu accent but preserves danger/save semantics", () => {
    const css = read("src/app/globals.css");
    expect(css).toContain("JUSTCTIS UI Design System V2");
    for (const intent of ["save", "view", "edit", "import", "archive", "danger", "neutral"]) {
      expect(css).toContain(`.action-button.ctis-action--${intent}`);
    }
    expect(css).toContain(':root[data-theme="light"]');
    expect(css).toContain(':root[data-theme="dark"]');
    expect(css).toContain("border-top:3px solid var(--menu-accent)");
    expect(css).toContain("outline:3px solid var(--menu-accent)");
    expect(css).toContain("box-shadow:0 0 0 3px var(--menu-tint)");
    expect(css).toContain("var(--ctis-danger-bg)");
    expect(css).toContain("@media(prefers-reduced-motion:reduce)");
    expect(css).toContain(".theme-settings-preview");
  });

  it("reuses semantic components in Stakeholder, XLSX, VM and Activity forms", () => {
    for (const path of [
      "src/components/stakeholders/stakeholder-create-form.tsx",
      "src/components/stakeholders/stakeholder-edit-form.tsx",
      "src/components/infrastructure/vm-asset-form.tsx",
      "src/components/activities/activity-form.tsx",
    ]) {
      const form = read(path);
      expect(form).toContain("ctis-form-panel");
      expect(form).toContain("<CtisFormSection");
      expect(form).toContain('<CtisButton intent="save"');
      expect(form).toContain('<CtisButton intent="neutral"');
    }
    for (const path of [
      "src/components/stakeholders/stakeholder-import-form.tsx",
      "src/components/stakeholders/stakeholder-bulk-update-form.tsx",
    ]) {
      expect(read(path)).toContain("<CtisActionLink");
      expect(read(path)).toContain("<CtisButton");
    }
    expect(read("src/components/documents/document-relink-panel.tsx"))
      .toContain('<CtisButton intent="save"');
    for (const path of [
      "src/components/admin/sector-management.tsx",
      "src/components/admin/reference-management.tsx",
    ]) {
      expect(read(path)).toContain("<CtisFormSection");
      expect(read(path)).toContain('<CtisButton intent="save"');
      expect(read(path)).toContain('<CtisButton intent="neutral"');
    }
    for (const path of [
      "src/components/documents/document-uploader.tsx",
      "src/components/documents/document-registry-editor.tsx",
    ]) {
      expect(read(path)).toContain('<CtisButton intent="save"');
      expect(read(path)).toContain("ctis-document-form");
    }
  });
});
