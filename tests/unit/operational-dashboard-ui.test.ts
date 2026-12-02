import { readFileSync } from "node:fs";
import type { PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
import { getDashboardVmSummary } from "@/modules/dashboard/summary";
import { dashboardVmEnvironmentVisual, dashboardVmStatusVisual } from "@/components/dashboard/dashboard-category-visual";

describe("Operational dashboard and unified table UI", () => {
  it("counts running and legacy active as active inventory and resolves environment codes", async () => {
    const count = vi.fn().mockResolvedValueOnce(4).mockResolvedValueOnce(3);
    const groupBy = vi.fn().mockResolvedValueOnce([
      { status: "running", _count: { _all: 2 } }, { status: "active", _count: { _all: 1 } },
      { status: "stopped", _count: { _all: 1 } },
    ]).mockResolvedValueOnce([
      { environment: "ENVM001", _count: { _all: 2 } },
      { environment: "ENVM003", _count: { _all: 1 } },
      { environment: null, _count: { _all: 1 } },
    ]);
    const client = {
      vmAsset: { count, groupBy, aggregate: vi.fn().mockResolvedValue({ _max: { updatedAt: null } }) },
      referenceOption: { findMany: vi.fn().mockResolvedValue([
        { code: "ENVM001", label: "Production", badgeTone: "finance" },
        { code: "ENVM003", label: "Lab", badgeTone: "government" },
      ]) },
      $transaction: (queries: Array<Promise<unknown>>) => Promise.all(queries),
    } as unknown as PrismaClient;
    const result = await getDashboardVmSummary(client);
    expect(result).toMatchObject({ total: 4, active_total: 3, by_environment: [
      { environment: "ENVM001", label: "Production", count: 2, badge_tone: "finance" },
      { environment: "ENVM003", label: "Lab", count: 1, badge_tone: "government" },
      { environment: null, label: "Belum ditetapkan", count: 1 },
    ] });
    expect(count).toHaveBeenNthCalledWith(2, { where: { archivedAt: null, status: { in: ["active", "running"], mode: "insensitive" } } });
  });
  it("preserves palette overrides and semantic status colors", () => {
    expect(dashboardVmEnvironmentVisual("Production", "transport").tone).toBe("transport");
    expect(dashboardVmStatusVisual("running").tone).toBe("finance");
    expect(dashboardVmStatusVisual("stopped").tone).toBe("health");
  });
  it("reuses stakeholder row icons and one table/card dataset, without changing archive semantics", () => {
    for (const path of ["src/components/infrastructure/vm-inventory.tsx", "src/components/activities/activity-list.tsx"]) {
      const source = readFileSync(path, "utf8");
      expect(source).toContain("<CtisTableView");
      expect(source).toContain("<CtisRowActions");
      expect(source).toContain("<CtisIconLink");
      expect(source).toContain('icon="eye" intent="view"');
      expect(source).toContain('icon="archive" intent="archive"');
      expect(source).toContain("<CtisPagination");
      expect(source).toContain("onPageChange={setPage}");
      expect(source).toContain("bukan hapus permanen");
      expect(source).toContain('data-label="Aksi"');
    }
    const css = readFileSync("src/app/globals.css", "utf8");
    expect(css).toContain(".status-chip.vm-status-running,.status-chip.activity-status-completed");
    expect(css).toContain("color:var(--ctis-save-fg);background:var(--ctis-save-bg)");
    const dashboard = readFileSync("src/components/dashboard/dashboard-summary.tsx", "utf8");
    expect(dashboard).toContain("dashboardVmEnvironmentVisual(label, badge_tone)");
    expect(dashboard).toContain('unit="VM"');
  });
});
