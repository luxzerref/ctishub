import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { sectorDeleteBlocker, referenceDeleteBlocker } from "@/modules/admin/master-data-delete";

describe("Master Data deletion feedback", () => {
  it("permits unlinked sectors and explains subsector-only dependencies", () => {
    expect(sectorDeleteBlocker({ stakeholders: 0, subsectorOptions: 0 })).toBeNull();
    expect(sectorDeleteBlocker({ stakeholders: 0, subsectorOptions: 2 })).toContain("2 subsektor");
    expect(sectorDeleteBlocker({ stakeholders: 3, subsectorOptions: 2 })).toContain("3 stakeholder dan 2 subsektor");
  });
  it("permits new Pembina but explains label-only relationships", () => {
    expect(referenceDeleteBlocker({ isProtected: false, usageCount: 0, supervisorUsage: { stakeholderSupervisors: 0, supervisedLabels: 0 } })).toBeNull();
    expect(referenceDeleteBlocker({ isProtected: false, usageCount: 5, supervisorUsage: { stakeholderSupervisors: 0, supervisedLabels: 5 } })).toContain("5 Labeling CTIS");
    expect(referenceDeleteBlocker({ isProtected: true, usageCount: 0 })).toContain("dilindungi");
  });
  it("keeps delete controls responsive to explain the block without sending a DELETE", () => {
    const sector = readFileSync("src/components/admin/sector-management.tsx", "utf8");
    const reference = readFileSync("src/components/admin/reference-management.tsx", "utf8");
    expect(sector).not.toContain("disabled={saving || sector._count.stakeholders > 0}");
    expect(reference).not.toContain("disabled={busy || row.usageCount > 0 || row.isProtected}");
    for (const [source, blocker] of [[sector, "sectorDeleteBlocker"], [reference, "referenceDeleteBlocker"]]) {
      const handler = source.slice(source.indexOf("async function remove("));
      expect(handler.indexOf("const blocker = " + blocker)).toBeLessThan(handler.indexOf("window.confirm("));
      expect(handler).toContain('setError(blocker);');
      expect(source).toContain("<AdminNoticeDialog error={error} feedback={feedback}");
    }
  });
});
