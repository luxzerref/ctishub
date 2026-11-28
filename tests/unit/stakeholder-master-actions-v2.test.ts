import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { parseReferenceCreate } from "@/modules/admin/reference-options";

const ui = readFileSync(new URL("../../src/components/admin/reference-management.tsx", import.meta.url), "utf8");
const backend = readFileSync(new URL("../../src/modules/admin/reference-options.ts", import.meta.url), "utf8");

function ownership(code: string) {
  return parseReferenceCreate({ category: "ownership_type", code, label: "Uji Kategori" });
}

describe("Master Data ownership extensions and visible actions", () => {
  it("accepts new ownership extension codes", () => {
    expect(ownership("OWN010").code).toBe("OWN010");
    expect(ownership("OWN999").code).toBe("OWN999");
  });

  it.each(["OWN001", "OWN009", "OWN000", "OWN1000", "ABC01"])(
    "rejects non-extension ownership codes: %s",
    (code) => expect(() => ownership(code)).toThrow(),
  );

  it("keeps the fixed organization types unextendable", () => {
    expect(backend).toContain('if (input.category === "organization_type")');
    expect(backend).not.toContain('if (input.category === "organization_type" || input.category === "ownership_type")');
  });

  it("lets users create ownership options and keeps core codes protected", () => {
    expect(ui).toContain('disabled={category === "organization_type"}');
    expect(ui).toContain("OWN001–OWN009 adalah kategori baku yang dilindungi");
    expect(backend).toContain('if (current.category === "ownership_type"');
  });

  it("keeps the same column order as Sector, with actions at the far right", () => {
    expect(ui.indexOf('<th scope="col">Tindakan</th>')).toBeGreaterThan(
      ui.indexOf('<th scope="col">Status</th>'),
    );
    expect(ui.indexOf('<td className="admin-actions" data-label="Tindakan">')).toBeGreaterThan(
      ui.indexOf('<td>{row.usageCount} data</td>'),
    );
    expect(ui).toContain('onClick={() => startEditing(row)}');
    expect(ui).toContain('onClick={() => void remove(row)}');
  });

  it("uses the Sector badge palette and preserves subsector context", () => {
    expect(ui).toContain('import { SectorBadge, getSectorTone }');
    expect(ui).toContain('referenceBadgeTone(category, sectorById.get(row.sectorId ?? ""))');
    expect(ui).toContain('<SectorBadge sector={sectorById.get(row.sectorId)} />');
    expect(ui).toContain("admin-table-reference-subsector");
  });

  it("reserves space for horizontal actions in both table variants", () => {
    const css = readFileSync(new URL("../../src/app/globals.css", import.meta.url), "utf8");
    expect(css).toContain(".admin-console .admin-table-reference{min-width:920px;}");
    expect(css).toContain(".admin-console .admin-table-reference-subsector{min-width:1180px;}");
    expect(css).toContain("white-space:nowrap;overflow-wrap:normal;");
    expect(css).toContain(".admin-console .admin-table-reference-subsector th:nth-child(7){width:22%;}");
  });
});
