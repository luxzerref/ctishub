import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import {
  DashboardQueryError,
  parseDashboardFilters,
  stakeholderMetricsUnavailable,
} from "@/modules/dashboard/summary";

describe("dashboard filter validation and authorization shape", () => {
  it("accepts only supported opaque filters", () => {
    expect(
      parseDashboardFilters(
        new URLSearchParams("sector_id=sector_01&stakeholder_status=active&stage_id=stage-01&workflow_version_id=version_01"),
      ),
    ).toEqual({
      sectorId: "sector_01",
      sectorUnassigned: false,
      stakeholderId: null,
      stakeholderStatus: "active",
      stageId: "stage-01",
      workflowVersionId: "version_01",
    });
  });

  it("supports explicit unassigned-sector and validates stakeholder status filters", () => {
    expect(parseDashboardFilters(new URLSearchParams("sector_id=__unassigned__"))).toMatchObject({
      sectorId: "__unassigned__",
      sectorUnassigned: true,
    });
    expect(() => parseDashboardFilters(new URLSearchParams("stakeholder_status=complete"))).toThrow(
      DashboardQueryError,
    );
  });

  it("rejects unsupported implementation year instead of silently ignoring it", () => {
    expect(() => parseDashboardFilters(new URLSearchParams("implementation_year=2026"))).toThrow(
      DashboardQueryError,
    );
  });

  it("rejects malformed stakeholder IDs", () => {
    expect(() => parseDashboardFilters(new URLSearchParams("stakeholder_id=not/an/id"))).toThrow(
      DashboardQueryError,
    );
  });

  it("returns no stakeholder aggregates when the stakeholder permission is absent", () => {
    const result = stakeholderMetricsUnavailable();

    expect(result.stakeholder_metrics_available).toBe(false);
    expect(result.stakeholders).toBeNull();
    expect(result.unavailable_metrics).toContain("Statistik Stakeholder memerlukan stakeholders:read");
  });
});
