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
    getRecentStakeholderActivity: vi.fn(),
  };
});

import { GET } from "@/app/api/v1/dashboard/summary/route";
import { requireServerPermission } from "@/modules/auth/authorization";
import { getDashboardSummary, getRecentStakeholderActivity } from "@/modules/dashboard/summary";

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
      .mockResolvedValueOnce({ ok: false, status: 403 });
    const response = await GET(new NextRequest("http://localhost/api/v1/dashboard/summary"));

    expect(response.status).toBe(200);
    expect(getDashboardSummary).not.toHaveBeenCalled();
    expect(await response.json()).toMatchObject({
      data: { stakeholder_metrics_available: false, stakeholders: null },
    });
  });

  it("queries only after dashboard and stakeholder permissions succeed", async () => {
    vi.mocked(requireServerPermission)
      .mockResolvedValueOnce({ ok: true, actor })
      .mockResolvedValueOnce({ ok: true, actor })
      .mockResolvedValueOnce({ ok: true, actor });
    vi.mocked(getDashboardSummary).mockResolvedValue({
      generated_at: "2026-10-13T00:00:00.000Z",
      stakeholder_metrics_available: true,
      stakeholders: { total: 0, by_status: [], by_sector: [], workflow_progress: [] },
      recent_activity: null,
      unavailable_metrics: [],
    });
    vi.mocked(getRecentStakeholderActivity).mockResolvedValue([]);
    const response = await GET(
      new NextRequest("http://localhost/api/v1/dashboard/summary?sector_id=sector-1"),
    );

    expect(response.status).toBe(200);
    expect(requireServerPermission).toHaveBeenNthCalledWith(1, "dashboard:read");
    expect(requireServerPermission).toHaveBeenNthCalledWith(2, "stakeholders:read");
    expect(requireServerPermission).toHaveBeenNthCalledWith(3, "stakeholder-activity:read");
    expect(getDashboardSummary).toHaveBeenCalledWith({
      sectorId: "sector-1",
      stakeholderId: null,
      stageId: null,
      workflowVersionId: null,
    });
    expect(getRecentStakeholderActivity).toHaveBeenCalledOnce();
    expect(await response.json()).toMatchObject({ data: { recent_activity: [] } });
  });

  it("omits recent activity when the separate activity permission is missing", async () => {
    vi.mocked(requireServerPermission)
      .mockResolvedValueOnce({ ok: true, actor })
      .mockResolvedValueOnce({ ok: true, actor })
      .mockResolvedValueOnce({ ok: false, status: 403 });
    vi.mocked(getDashboardSummary).mockResolvedValue({
      generated_at: "2026-10-13T00:00:00.000Z",
      stakeholder_metrics_available: true,
      stakeholders: { total: 0, by_status: [], by_sector: [], workflow_progress: [] },
      recent_activity: null,
      unavailable_metrics: ["Aktivitas terbaru"],
    });
    const response = await GET(new NextRequest("http://localhost/api/v1/dashboard/summary"));

    expect(response.status).toBe(200);
    expect(getRecentStakeholderActivity).not.toHaveBeenCalled();
    expect(await response.json()).toMatchObject({
      data: { recent_activity: null, unavailable_metrics: ["Aktivitas terbaru"] },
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
