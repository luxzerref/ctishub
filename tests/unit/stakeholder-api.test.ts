import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/auth/authorization", () => ({
  requireServerPermission: vi.fn(),
}));
vi.mock("@/modules/stakeholders/read", () => ({
  listStakeholders: vi.fn(),
  parseStakeholderListQuery: vi.fn(() => ({
    page: 1,
    pageSize: 20,
    search: "",
    sectorId: null,
    sort: "name",
    order: "asc",
  })),
  StakeholderQueryError: class StakeholderQueryError extends Error {
    constructor(readonly field: string) {
      super(field);
    }
  },
  getStakeholderById: vi.fn(),
  getStakeholderProgress: vi.fn(),
  listStakeholderSectors: vi.fn(),
}));

import { GET as getStakeholderList } from "@/app/api/v1/stakeholders/route";
import { GET as getStakeholderDetail } from "@/app/api/v1/stakeholders/[id]/route";
import { GET as getStakeholderProgressRoute } from "@/app/api/v1/stakeholders/[id]/progress/route";
import { requireServerPermission } from "@/modules/auth/authorization";
import { getStakeholderById, getStakeholderProgress, listStakeholders } from "@/modules/stakeholders/read";

describe("Stakeholder API authorization", () => {
  beforeEach(() => {
    vi.mocked(requireServerPermission).mockReset();
    vi.mocked(listStakeholders).mockReset();
    vi.mocked(getStakeholderById).mockReset();
    vi.mocked(getStakeholderProgress).mockReset();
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
    expect(getStakeholderById).not.toHaveBeenCalled();
  });

  it("returns 401 and does not query a protected progress route without a valid session", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: false, status: 401 });
    const response = await getStakeholderProgressRoute(new Request("http://localhost"), {
      params: Promise.resolve({ id: "opaque-cuid" }),
    });

    expect(response.status).toBe(401);
    expect(getStakeholderProgress).not.toHaveBeenCalled();
  });

  it("returns a versioned progress summary without exposing stage-event details", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({
      ok: true,
      actor: { id: "user-id", email: "test@example.invalid", fullName: "Test", permissions: new Set() },
    });
    vi.mocked(getStakeholderProgress).mockResolvedValue({ workflow_instances: [] });
    const response = await getStakeholderProgressRoute(new Request("http://localhost"), {
      params: Promise.resolve({ id: "opaque-cuid" }),
    });

    expect(response.status).toBe(200);
    expect(getStakeholderProgress).toHaveBeenCalledWith("opaque-cuid");
    expect(await response.json()).toEqual({ data: { workflow_instances: [] } });
  });

  it("authorizes before querying and returns the paged list", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({
      ok: true,
      actor: { id: "user-id", email: "test@example.invalid", fullName: "Test", permissions: new Set() },
    });
    vi.mocked(listStakeholders).mockResolvedValue({
      data: [],
      meta: { page: 1, page_size: 20, total: 0 },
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
