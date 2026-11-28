import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/auth/authorization", () => ({
  requireServerPermission: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/modules/dashboard/summary", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/modules/dashboard/summary")>();
  return {
    ...actual,
    getDashboardSummary: vi.fn(),
    getDashboardActivitySummary: vi.fn(),
    getDashboardVmSummary: vi.fn(),
    getRecentStakeholderActivity: vi.fn(),
  };
});

import { GET } from "@/app/api/v1/dashboard/summary/route";
import { requireServerPermission } from "@/modules/auth/authorization";
import {
  getDashboardActivitySummary,
  getDashboardSummary,
  getDashboardVmSummary,
  getRecentStakeholderActivity,
  stakeholderMetricsUnavailable,
} from "@/modules/dashboard/summary";

const actor = {
  id: "user-id",
  email: "dashboard@example.invalid",
  fullName: "Dashboard Test",
  permissions: new Set(["dashboard:read", "stakeholders:read"]),
};

describe("dashboard summary API authorization", () => {
  beforeEach(() => {
    vi.mocked(requireServerPermission).mockReset();
    vi.mocked(getDashboardSummary).mockReset();
    vi.mocked(getDashboardActivitySummary).mockReset();
    vi.mocked(getDashboardVmSummary).mockReset();
    vi.mocked(getRecentStakeholderActivity).mockReset();
  });

  it("returns 401 without a valid session", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: false, status: 401 });
    const response = await GET(new NextRequest("http://localhost/api/v1/dashboard/summary"));

    expect(response.status).toBe(401);
    expect(getDashboardSummary).not.toHaveBeenCalled();
  });

  it("returns 403 without dashboard:read", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: false, status: 403 });
    const response = await GET(new NextRequest("http://localhost/api/v1/dashboard/summary"));

    expect(response.status).toBe(403);
    expect(getDashboardSummary).not.toHaveBeenCalled();
  });

  it("does not query stakeholder aggregates without stakeholders:read", async () => {
    vi.mocked(requireServerPermission)
      .mockResolvedValueOnce({ ok: true, actor })
      .mockResolvedValueOnce({ ok: false, status: 403 })
      .mockResolvedValueOnce({ ok: true, actor })
      .mockResolvedValueOnce({ ok: false, status: 403 });
    vi.mocked(getDashboardActivitySummary).mockResolvedValue({ upcoming: [], data_updated_at: null });
    const response = await GET(new NextRequest("http://localhost/api/v1/dashboard/summary"));

    expect(response.status).toBe(200);
    expect(getDashboardSummary).not.toHaveBeenCalled();
    expect(getDashboardActivitySummary).toHaveBeenCalledOnce();
    expect(getDashboardVmSummary).not.toHaveBeenCalled();
    expect(await response.json()).toMatchObject({
      data: {
        stakeholder_metrics_available: false,
        stakeholders: null,
        activities: { upcoming: [] },
        vm_inventory: null,
      },
    });
  });

  it("queries only after dashboard and stakeholder permissions succeed", async () => {
    vi.mocked(requireServerPermission)
      .mockResolvedValueOnce({ ok: true, actor })
      .mockResolvedValueOnce({ ok: true, actor })
      .mockResolvedValueOnce({ ok: true, actor })
      .mockResolvedValueOnce({ ok: true, actor })
      .mockResolvedValueOnce({ ok: true, actor });
    vi.mocked(getDashboardSummary).mockResolvedValue({
      generated_at: "2026-10-13T00:00:00.000Z",
      data_updated_at: null,
      stakeholder_metrics_available: true,
      stakeholders: {
        total: 0,
        by_status: [],
        by_sector: [],
        sector_options: [],
        by_sector_status: [],
        by_ctis_label: [],
        by_implementation_year: [],
        by_implementation_year_sector: [],
        by_implementation_year_ctis_label: [],
        data_updated_at: null,
        workflow_progress: [],
      },
      activities: null,
      vm_inventory: null,
      recent_activity: null,
      unavailable_metrics: ["Agenda Kegiatan", "Total dan status inventaris VM", "Aktivitas terbaru"],
    });
    vi.mocked(getDashboardActivitySummary).mockResolvedValue({ upcoming: [], data_updated_at: null });
    vi.mocked(getDashboardVmSummary).mockResolvedValue({
      total: 0,
      active_total: 0,
      by_status: [],
      by_environment: [],
      data_updated_at: null,
    });
    vi.mocked(getRecentStakeholderActivity).mockResolvedValue([]);
    const response = await GET(
      new NextRequest("http://localhost/api/v1/dashboard/summary?sector_id=sector-1"),
    );

    expect(response.status).toBe(200);
    expect(requireServerPermission).toHaveBeenNthCalledWith(1, "dashboard:read");
    expect(requireServerPermission).toHaveBeenNthCalledWith(2, "stakeholders:read");
    expect(requireServerPermission).toHaveBeenNthCalledWith(3, "activities:read");
    expect(requireServerPermission).toHaveBeenNthCalledWith(4, "vm-assets:read");
    expect(requireServerPermission).toHaveBeenNthCalledWith(5, "stakeholder-activity:read");
    expect(getDashboardSummary).toHaveBeenCalledWith({
      sectorId: "sector-1",
      sectorUnassigned: false,
      stakeholderId: null,
      stakeholderStatus: null,
      stageId: null,
      workflowVersionId: null,
    });
    expect(getDashboardActivitySummary).toHaveBeenCalledOnce();
    expect(getDashboardVmSummary).toHaveBeenCalledOnce();
    expect(getRecentStakeholderActivity).toHaveBeenCalledOnce();
    expect(await response.json()).toMatchObject({
      data: { recent_activity: [], activities: { upcoming: [] }, vm_inventory: { total: 0 } },
    });
  });

  it("does not query protected module summaries without their read permissions", async () => {
    vi.mocked(requireServerPermission)
      .mockResolvedValueOnce({ ok: true, actor })
      .mockResolvedValueOnce({ ok: true, actor })
      .mockResolvedValueOnce({ ok: false, status: 403 })
      .mockResolvedValueOnce({ ok: false, status: 403 })
      .mockResolvedValueOnce({ ok: false, status: 403 });
    vi.mocked(getDashboardSummary).mockResolvedValue({
      ...stakeholderMetricsUnavailable(),
      stakeholder_metrics_available: true,
      stakeholders: {
        total: 0,
        by_status: [],
        by_sector: [],
        sector_options: [],
        by_sector_status: [],
        by_ctis_label: [],
        by_implementation_year: [],
        by_implementation_year_sector: [],
        by_implementation_year_ctis_label: [],
        data_updated_at: null,
        workflow_progress: [],
      },
      unavailable_metrics: ["Aktivitas terbaru", "Agenda Kegiatan", "Total dan status inventaris VM"],
    });
    const response = await GET(new NextRequest("http://localhost/api/v1/dashboard/summary"));

    expect(response.status).toBe(200);
    expect(getRecentStakeholderActivity).not.toHaveBeenCalled();
    expect(getDashboardActivitySummary).not.toHaveBeenCalled();
    expect(getDashboardVmSummary).not.toHaveBeenCalled();
    expect(await response.json()).toMatchObject({
      data: {
        recent_activity: null,
        activities: null,
        vm_inventory: null,
        unavailable_metrics: expect.arrayContaining([
          "Aktivitas terbaru",
          "Agenda Kegiatan memerlukan activities:read",
          "Ringkasan VM memerlukan vm-assets:read",
        ]),
      },
    });
  });

  it("rejects invalid query parameters before reading aggregates", async () => {
    vi.mocked(requireServerPermission)
      .mockResolvedValueOnce({ ok: true, actor });
    const response = await GET(
      new NextRequest("http://localhost/api/v1/dashboard/summary?implementation_year=2026"),
    );

    expect(response.status).toBe(400);
    expect(getDashboardSummary).not.toHaveBeenCalled();
  });
});
