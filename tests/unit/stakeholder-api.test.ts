import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/auth/authorization", () => ({
  requireServerPermission: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/modules/stakeholders/mutations", () => ({
  createStakeholder: vi.fn(),
  parseStakeholderMutation: vi.fn(),
  setStakeholderArchived: vi.fn(),
  StakeholderMutationError: class StakeholderMutationError extends Error {
    constructor(readonly status: number, readonly code: string, readonly field?: string) {
      super(code);
    }
  },
  updateStakeholder: vi.fn(),
}));
vi.mock("@/modules/stakeholders/read", () => ({
  listStakeholders: vi.fn(),
  parseStakeholderListQuery: vi.fn(() => ({
    page: 1,
    pageSize: 20,
    search: "",
    sectorId: null,
    stakeholderStatus: null,
    implementationStageId: null,
    ndaStatus: null,
    includeArchived: false,
    sort: "name",
    order: "asc",
  })),
  StakeholderQueryError: class StakeholderQueryError extends Error {
    constructor(readonly field: string) {
      super(field);
    }
  },
  getStakeholderOverview: vi.fn(),
  getStakeholderProgress: vi.fn(),
  getStakeholderNdas: vi.fn(),
  getStakeholderIpAssets: vi.fn(),
  getStakeholderActivities: vi.fn(),
  listStakeholderSectors: vi.fn(),
}));

import { GET as getStakeholderList } from "@/app/api/v1/stakeholders/route";
import { GET as getStakeholderDetail } from "@/app/api/v1/stakeholders/[id]/route";
import { GET as getStakeholderProgressRoute } from "@/app/api/v1/stakeholders/[id]/progress/route";
import { GET as getStakeholderNdasRoute } from "@/app/api/v1/stakeholders/[id]/ndas/route";
import { GET as getStakeholderAssetsRoute } from "@/app/api/v1/stakeholders/[id]/ip-assets/route";
import { GET as getStakeholderActivitiesRoute } from "@/app/api/v1/stakeholders/[id]/activities/route";
import { requireServerPermission } from "@/modules/auth/authorization";
import {
  getStakeholderActivities,
  getStakeholderIpAssets,
  getStakeholderNdas,
  getStakeholderOverview,
  getStakeholderProgress,
  listStakeholders,
} from "@/modules/stakeholders/read";

describe("Stakeholder API authorization", () => {
  beforeEach(() => {
    vi.mocked(requireServerPermission).mockReset();
    vi.mocked(listStakeholders).mockReset();
    vi.mocked(getStakeholderOverview).mockReset();
    vi.mocked(getStakeholderProgress).mockReset();
    vi.mocked(getStakeholderNdas).mockReset();
    vi.mocked(getStakeholderIpAssets).mockReset();
    vi.mocked(getStakeholderActivities).mockReset();
  });

  it("returns 401 for an unauthenticated list request", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: false, status: 401 });
    const response = await getStakeholderList(new NextRequest("http://localhost/api/v1/stakeholders"));

    expect(response.status).toBe(401);
    expect(listStakeholders).not.toHaveBeenCalled();
    expect(await response.json()).toMatchObject({
      error: { code: "UNAUTHORIZED", request_id: expect.any(String) },
    });
  });

  it("returns 403 for an authenticated list request without stakeholders:read", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: false, status: 403 });
    const response = await getStakeholderList(new NextRequest("http://localhost/api/v1/stakeholders"));

    expect(response.status).toBe(403);
    expect(listStakeholders).not.toHaveBeenCalled();
    expect(await response.json()).toMatchObject({
      error: { code: "FORBIDDEN", request_id: expect.any(String) },
    });
  });

  it("returns 403 for a user without permission on a direct detail request", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: false, status: 403 });
    const response = await getStakeholderDetail(new Request("http://localhost"), {
      params: Promise.resolve({ id: "opaque-cuid" }),
    });

    expect(response.status).toBe(403);
    expect(getStakeholderOverview).not.toHaveBeenCalled();
  });

  it("returns 401 and does not query a protected progress route without a valid session", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: false, status: 401 });
    const response = await getStakeholderProgressRoute(new Request("http://localhost"), {
      params: Promise.resolve({ id: "opaque-cuid" }),
    });

    expect(response.status).toBe(401);
    expect(getStakeholderProgress).not.toHaveBeenCalled();
  });

  it.each([
    ["NDA", getStakeholderNdasRoute, "stakeholder-nda:read", getStakeholderNdas],
    ["IP assets", getStakeholderAssetsRoute, "stakeholder-ip:read", getStakeholderIpAssets],
    ["activity", getStakeholderActivitiesRoute, "stakeholder-activity:read", getStakeholderActivities],
  ] as const)("requires a fresh database permission for %s records", async (_label, route, permission, query) => {
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: false, status: 403 });
    const response = await route(new Request("http://localhost"), {
      params: Promise.resolve({ id: "opaque-cuid" }),
    });
    expect(response.status).toBe(403);
    expect(requireServerPermission).toHaveBeenCalledWith(permission);
    expect(query).not.toHaveBeenCalled();
  });

  it("returns a versioned progress summary without exposing stage-event details", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({
      ok: true,
      actor: { id: "user-id", email: "test@example.invalid", fullName: "Test", permissions: new Set() },
    });
    vi.mocked(getStakeholderProgress).mockResolvedValue({ workflow_instances: [], milestones: [] });
    const response = await getStakeholderProgressRoute(new Request("http://localhost"), {
      params: Promise.resolve({ id: "opaque-cuid" }),
    });

    expect(response.status).toBe(200);
    expect(getStakeholderProgress).toHaveBeenCalledWith("opaque-cuid");
    expect(await response.json()).toEqual({ data: { workflow_instances: [], milestones: [] } });
  });

  it("authorizes before querying and returns the paged list", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({
      ok: true,
      actor: { id: "user-id", email: "test@example.invalid", fullName: "Test", permissions: new Set() },
    });
    vi.mocked(listStakeholders).mockResolvedValue({
      data: [],
      meta: { page: 1, page_size: 20, total: 0 },
      summary: {
        total: 0,
        status_counts: { active: 0, expired: 0, in_progress: 0, queued: 0, interested: 0 },
        sectors: [],
      },
      filters: { sectors: [], workflow_stages: [] },
      access: { nda: true, ip: true },
    });
    const response = await getStakeholderList(
      new NextRequest("http://localhost/api/v1/stakeholders?page=1&page_size=20"),
    );

    expect(response.status).toBe(200);
    expect(requireServerPermission).toHaveBeenCalledWith("stakeholders:read");
    expect(listStakeholders).toHaveBeenCalledOnce();
    expect(await response.json()).toMatchObject({ data: [], meta: { total: 0 } });
  });
});
