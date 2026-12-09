import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SectionHero } from "@/components/layout/section-hero";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { navigationGroups } from "@/config/navigation";

describe("Shared CTIS section hero", () => {
  it("renders accessible, actual heading text without relying on sample KPI data", () => {
    const html = renderToStaticMarkup(createElement(SectionHero, {
      eyebrow: "CTIS STAKEHOLDER",
      title: "Stakeholder",
      description: "Kelola direktori instansi.",
    }));
    expect(html).toContain("CTIS STAKEHOLDER");
    expect(html).toContain("<h1");
    expect(html).toContain("Stakeholder");
    expect(html).toContain("Kelola direktori instansi.");
    expect(html).not.toContain("DATA FIRST.");
    expect(html).not.toContain("SCOPE RESPECTED.");
    expect(html).not.toContain("hero-slogan");
    expect(html).toContain("section-hero");
  });

  it("hides redundant top-level breadcrumbs but preserves nested links", () => {
    for (const path of ["/", ...navigationGroups.flatMap(group => group.items.map(item => item.href))]) {
      expect(renderToStaticMarkup(createElement(Breadcrumbs, { pathname: path }))).toBe("");
    }
    const nested = renderToStaticMarkup(createElement(Breadcrumbs, { pathname: "/stakeholders/test-id" }));
    expect(nested).toContain('href="/stakeholders"');
    expect(nested).toContain('aria-current="page"');
    expect(nested).toContain("Detail");
  });

  it.each([
    "src/components/dashboard/dashboard-summary.tsx",
    "src/app/stakeholders/page.tsx",
    "src/app/stakeholders/[id]/page.tsx",
    "src/app/activities/page.tsx",
    "src/app/activities/[id]/page.tsx",
    "src/app/activities/new/page.tsx",
    "src/app/calendar/page.tsx",
    "src/app/infrastructure/page.tsx",
    "src/app/infrastructure/[id]/page.tsx",
    "src/app/infrastructure/new/page.tsx",
    "src/components/admin/admin-console.tsx",
    "src/app/admin/integrations/hermes/page.tsx",
    "src/components/layout/coming-soon.tsx",
    "src/components/layout/module-placeholder.tsx",
  ])("uses the same component in %s", (path) => {
    const source = readFileSync(resolve(path), "utf8");
    expect(source).toContain("<SectionHero");
  });

  it("keeps hero visuals theme aware and mobile responsive", () => {
    const css = readFileSync(resolve("src/app/globals.css"), "utf8");
    expect(css).toContain("PR-F: shared circuit-tree sidebar");
    expect(css).toContain(".app-shell .section-hero");
    expect(css).toContain("--hero-dot:");
    expect(css).toContain("@media(max-width:640px)");
    const compact = readFileSync(resolve("src/styles/ctis-primitives.css"), "utf8");
    expect(compact).toContain(".section-hero");
    expect(compact).toContain("min-height:116px");
    expect(compact).toContain(".hero-slogan {display:none;}");
  });
});
