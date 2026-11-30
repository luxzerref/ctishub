import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { parseMasterDataStyle, masterDataStyleData } from "@/modules/admin/master-data-style-input";
import { parseSectorCreate, parseSectorUpdate } from "@/modules/admin/sectors";
import { parseReferenceCreate, parseReferenceUpdate } from "@/modules/admin/reference-options";
import { resolveReferenceAlias } from "@/modules/reference/resolve";
import { SectorBadge } from "@/components/stakeholders/sector-badge";
import { dashboardCtisVisual, dashboardSectorVisual } from "@/components/dashboard/dashboard-category-visual";
import { groupDashboardCtisLabels } from "@/modules/dashboard/implementation-series";

describe("Master Data aliases and persistent palette", () => {
  it("parses cosmetic metadata separately from immutable identities", () => {
    expect(parseSectorCreate({ name: "Sektor", import_alias: "tik_qa", badge_tone: "ict" }))
      .toMatchObject({ name: "Sektor", import_alias: "TIK_QA", badge_tone: "ict" });
    expect(parseSectorUpdate({ import_alias: "NEW", badge_tone: "finance" }))
      .toEqual({ import_alias: "NEW", badge_tone: "finance" });
    expect(parseReferenceCreate({ category: "ctis_label", label: "Label", import_alias: "LBL" }))
      .toMatchObject({ import_alias: "LBL", code: undefined });
    expect(parseReferenceUpdate({ import_alias: "", badge_tone: null }))
      .toEqual({ import_alias: null, badge_tone: null });
    expect(masterDataStyleData({ import_alias: "TIK", badge_tone: "ict" }))
      .toEqual({ importAlias: "TIK", badgeTone: "ict" });
  });
  it("validates aliases and palette keys rather than accepting arbitrary CSS", () => {
    expect(() => parseMasterDataStyle({ import_alias: "BAD SPACE" })).toThrow("INVALID_IMPORT_ALIAS");
    expect(() => parseMasterDataStyle({ badge_tone: "#ff0000" })).toThrow("INVALID_BADGE_TONE");
    expect(() => parseMasterDataStyle({ import_alias: 123 })).toThrow("INVALID_IMPORT_ALIAS");
  });
  it("resolves ID, code, name, new alias and retained alias to the same canonical code", () => {
    const choices = [{ id: "stable-id", code: "SKT006", label: "Teknologi", importAlias: "TIK_NEW",
      importAliases: [{ alias: "TIK_OLD" }], isActive: true }];
    for (const key of ["stable-id", "SKT006", "Teknologi", "tik_new", "TIK_OLD"]) {
      expect(resolveReferenceAlias(key, choices)).toBe("SKT006");
    }
    expect(resolveReferenceAlias("TIK_OLD", [{ ...choices[0], isActive: false }])).toBeNull();
    expect(resolveReferenceAlias("TIK_OLD", [...choices, { id: "other", code: "OTHER", label: "TIK_OLD" }])).toBeNull();
  });
  it("uses the configured tone without replacing semantic icons or changing counts", () => {
    expect(renderToStaticMarkup(createElement(SectorBadge, { sector: { code: "SKT006", name: "TIK", badgeTone: "finance" } })))
      .toContain("sector-badge-finance");
    expect(dashboardSectorVisual("SKT006", "TIK", "finance")).toEqual({ tone: "finance", icon: "monitor" });
    expect(dashboardCtisVisual("PENDIDIKAN", "health")).toEqual({ tone: "health", icon: "graduation-cap" });
    expect(groupDashboardCtisLabels([{ ctisLabelCode: "PENDIDIKAN", status: "active", count: 3 }],
      [{ code: "PENDIDIKAN", name: "Pendidikan", badgeTone: "health" }])[0])
      .toMatchObject({ count: 3, badge_tone: "health" });
  });
});
