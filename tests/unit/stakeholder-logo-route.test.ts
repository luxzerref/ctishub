import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/auth/authorization", () => ({ requireServerPermission: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { stakeholder: { findUnique: vi.fn() } } }));
vi.mock("@/modules/stakeholders/logo-storage", () => ({
  saveStakeholderLogo: vi.fn(),
  deleteStakeholderLogo: vi.fn(),
}));

import { GET, PUT, DELETE } from "@/app/api/v1/stakeholders/[id]/logo/route";
import { requireServerPermission } from "@/modules/auth/authorization";
import { prisma } from "@/lib/prisma";
import { saveStakeholderLogo, deleteStakeholderLogo } from "@/modules/stakeholders/logo-storage";

const url = "http://localhost:3002/api/v1/stakeholders/stk-1/logo";
const context = { params: Promise.resolve({ id: "stk-1" }) };
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL/nwAAAABJRU5ErkJggg==",
  "base64",
);
const actor = { id: "qa-id", email: "qa@example.invalid", fullName: "QA", permissions: new Set<string>() };

describe("Stakeholder logo API authorization", () => {
  beforeEach(() => {
    vi.mocked(requireServerPermission).mockReset();
    vi.mocked(saveStakeholderLogo).mockReset();
    vi.mocked(deleteStakeholderLogo).mockReset();
    vi.mocked(prisma.stakeholder.findUnique).mockReset();
  });

  it("does not expose a logo without read permission", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: false, status: 403 });
    const result = await GET(new Request(url), context);
    expect(result.status).toBe(403);
    expect(prisma.stakeholder.findUnique).not.toHaveBeenCalled();
  });

  it("rejects cross-site uploads and unauthorized mutations before touching data", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor });
    const request = new Request(url, {
      method: "PUT",
      headers: { "Content-Type": "image/png", Origin: "https://evil.example", "Sec-Fetch-Site": "cross-site" },
      body: png,
    });
    const result = await PUT(request, context);
    expect(result.status).toBe(403);
    expect(saveStakeholderLogo).not.toHaveBeenCalled();
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: false, status: 403 });
    const deleteResult = await DELETE(new Request(url, { method: "DELETE" }), context);
    expect(deleteResult.status).toBe(403);
    expect(deleteStakeholderLogo).not.toHaveBeenCalled();
  });

  it("allows authorized PNG replacement and logs through the storage operation", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor });
    vi.mocked(saveStakeholderLogo).mockResolvedValue(true);
    const request = new Request(url, {
      method: "PUT",
      headers: { "Content-Type": "image/png", Origin: "http://localhost:3002" },
      body: png,
    });
    const result = await PUT(request, context);
    expect(result.status).toBe(200);
    expect(requireServerPermission).toHaveBeenCalledWith("stakeholders:update");
    expect(saveStakeholderLogo).toHaveBeenCalledWith("stk-1", expect.any(Uint8Array), "qa-id");
  });

  it("serves authorized image bytes with private no-store headers", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor });
    vi.mocked(prisma.stakeholder.findUnique).mockResolvedValue({
      archivedAt: null,
      logo: { mimeType: "image/png", bytes: png },
    } as never);
    const result = await GET(new Request(url), context);
    expect(result.status).toBe(200);
    expect(result.headers.get("Content-Type")).toBe("image/png");
    expect(result.headers.get("Cache-Control")).toContain("no-store");
    expect(new Uint8Array(await result.arrayBuffer()).byteLength).toBe(png.byteLength);
  });
});
