import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  findUnique: vi.fn(),
}));

vi.mock("next-auth", () => ({
  getServerSession: mocks.session,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { user: { findUnique: mocks.findUnique } },
}));
vi.mock("@/modules/auth/auth-options", () => ({
  authOptions: { session: { strategy: "jwt" } },
}));

import { GET } from "@/app/api/v1/auth/session-status/route";

describe("GET /api/v1/auth/session-status", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.session.mockResolvedValue({
      user: { id: "qa-auditor", sessionVersion: 3 },
    });
    mocks.findUnique.mockResolvedValue({ isActive: true, sessionVersion: 3 });
  });

  it("accepts an active current session without revealing personal information", async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ active: true });
    expect(response.headers.get("Cache-Control")).toContain("no-store");
    expect(response.headers.get("Vary")).toBe("Cookie");
  });

  it("rejects a role-changed stale JWT with 401", async () => {
    mocks.findUnique.mockResolvedValue({ isActive: true, sessionVersion: 4 });
    const response = await GET();
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ active: false });
  });

  it("rejects an anonymous session without looking up a user", async () => {
    mocks.session.mockResolvedValue(null);
    const response = await GET();
    expect(response.status).toBe(401);
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });

  it("rejects an inactive user", async () => {
    mocks.findUnique.mockResolvedValue({ isActive: false, sessionVersion: 3 });
    const response = await GET();
    expect(response.status).toBe(401);
  });

  it("returns 503 on database failure instead of falsely revoking the session", async () => {
    mocks.findUnique.mockRejectedValue(new Error("DB unavailable"));
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const response = await GET();
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ error: "SESSION_CHECK_UNAVAILABLE" });
      expect(response.headers.get("Cache-Control")).toContain("no-store");
    } finally {
      spy.mockRestore();
    }
  });
});
