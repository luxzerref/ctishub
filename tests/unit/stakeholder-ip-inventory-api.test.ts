import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/auth/authorization", () => ({ requireServerPermission: vi.fn() }));
vi.mock("@/modules/infrastructure/stakeholder-ip-assets", () => ({
  listStakeholderIpInventory: vi.fn(),
}));

import { GET } from "@/app/api/v1/infrastructure/stakeholder-ip-assets/route";
import { requireServerPermission } from "@/modules/auth/authorization";
import { listStakeholderIpInventory } from "@/modules/infrastructure/stakeholder-ip-assets";

describe("Private cross-stakeholder whitelist API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor: { id: "qa" } } as never);
    vi.mocked(listStakeholderIpInventory).mockResolvedValue({ data: [], next_cursor: null });
  });

  it("needs all three server-side permissions", async () => {
    vi.mocked(requireServerPermission)
      .mockResolvedValueOnce({ ok: true, actor: { id: "qa" } } as never)
      .mockResolvedValueOnce({ ok: true, actor: { id: "qa" } } as never)
      .mockResolvedValueOnce({ ok: false, status: 403 } as never);
    const response = await GET(new Request("http://localhost:3002/api/v1/infrastructure/stakeholder-ip-assets"));
    expect(response.status).toBe(403);
    expect(listStakeholderIpInventory).not.toHaveBeenCalled();
    expect(requireServerPermission).toHaveBeenNthCalledWith(3, "stakeholder-ip:read");
  });

  it("serves paginated items without public cache", async () => {
    const response = await GET(new Request("http://localhost:3002/api/v1/infrastructure/stakeholder-ip-assets?limit=10"));
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(listStakeholderIpInventory).toHaveBeenCalledWith(10, undefined);
  });

  it("rejects arbitrary filters and unbounded page requests", async () => {
    for (const suffix of ["?limit=200", "?cursor=../../../outside", "?status=all"]) {
      const response = await GET(new Request("http://localhost:3002/api/v1/infrastructure/stakeholder-ip-assets" + suffix));
      expect(response.status).toBe(400);
    }
    expect(listStakeholderIpInventory).not.toHaveBeenCalled();
  });
});
