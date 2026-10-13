import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    $queryRaw: vi.fn(),
  },
}));

import { prisma } from "@/lib/prisma";
import { reserveLoginAttempt } from "@/modules/auth/rate-limit";

describe("shared login rate limiter", () => {
  beforeEach(() => {
    vi.mocked(prisma.$queryRaw).mockReset();
  });

  it("fails closed when the database cannot reserve a login attempt", async () => {
    vi.mocked(prisma.$queryRaw).mockRejectedValue(new Error("database unavailable"));

    await expect(reserveLoginAttempt("synthetic-identifier-hash")).rejects.toThrow(
      "database unavailable",
    );
  });
});
