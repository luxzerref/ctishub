import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";

import { isSessionCurrent } from "@/modules/auth/session-liveness";
import {
  isSessionRevokedResponse,
  SessionExpiredDialog,
  SESSION_CHECK_INTERVAL_MS,
} from "@/components/auth/session-lock";

function mockClient(account: { isActive: boolean; sessionVersion: number } | null) {
  const findUnique = vi.fn().mockResolvedValue(account);
  const client = { user: { findUnique } } as unknown as Pick<PrismaClient, "user">;
  return { client, findUnique };
}

describe("sessionVersion liveness for all CTIS users", () => {
  it("accepts an active user when the token version matches", async () => {
    const { client, findUnique } = mockClient({ isActive: true, sessionVersion: 5 });
    expect(await isSessionCurrent(client, { userId: "qa-user", sessionVersion: 5 })).toBe(true);
    expect(findUnique).toHaveBeenCalledWith({
      where: { id: "qa-user" },
      select: { isActive: true, sessionVersion: true },
    });
  });

  it("revokes sessions immediately on a role-permission version change", async () => {
    const { client } = mockClient({ isActive: true, sessionVersion: 6 });
    expect(await isSessionCurrent(client, { userId: "qa-user", sessionVersion: 5 })).toBe(false);
  });

  it("rejects disabled and missing accounts", async () => {
    const inactive = mockClient({ isActive: false, sessionVersion: 5 });
    const missing = mockClient(null);
    expect(await isSessionCurrent(inactive.client, { userId: "qa-user", sessionVersion: 5 })).toBe(false);
    expect(await isSessionCurrent(missing.client, { userId: "qa-user", sessionVersion: 5 })).toBe(false);
  });

  it("never queries the database for a missing or malformed session", async () => {
    const { client, findUnique } = mockClient({ isActive: true, sessionVersion: 0 });
    expect(await isSessionCurrent(client, null)).toBe(false);
    expect(await isSessionCurrent(client, { userId: "", sessionVersion: 0 })).toBe(false);
    expect(await isSessionCurrent(client, { userId: "qa", sessionVersion: -1 })).toBe(false);
    expect(await isSessionCurrent(client, { userId: "qa", sessionVersion: Number.NaN })).toBe(false);
    expect(findUnique).not.toHaveBeenCalled();
  });
});

describe("client-side session lock safety", () => {
  it("only treats HTTP 401 as a revoked session, never HTTP 403 or server failures", () => {
    expect(isSessionRevokedResponse(401)).toBe(true);
    for (const code of [200, 204, 403, 404, 429, 500, 502, 503]) {
      expect(isSessionRevokedResponse(code)).toBe(false);
    }
  });

  it("checks a visible tab at an interval rather than requiring a manual refresh", () => {
    expect(SESSION_CHECK_INTERVAL_MS).toBe(10_000);
  });

  it("renders an accessible, non-dismissible modal with a login action", () => {
    const html = renderToStaticMarkup(createElement(SessionExpiredDialog, {
      onLogin: () => undefined,
    }));
    expect(html).toContain('role="alertdialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain("Sesi Anda telah berakhir");
    expect(html).toContain("Masuk kembali");
    expect(html).toContain("session-lock-dialog");
  });
});
