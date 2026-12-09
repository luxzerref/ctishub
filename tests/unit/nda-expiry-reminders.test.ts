import { describe, expect, it } from "vitest";

import { jakartaToday, ndaExpiryReminder, resolveNdaValidity, ndaValidityCounts } from "@/modules/stakeholders/nda-reminders";

describe("Formal NDA expiry notifications (WIB calendar days)", () => {
  it("uses Indonesia's UTC+7 calendar date when UTC is still the prior day", () => {
    expect(jakartaToday(new Date("2026-11-24T18:30:00Z"))).toBe("2026-11-25");
  });
  it("distinguishes overdue, today, near-term and out-of-range expiry", () => {
    const now = new Date("2026-11-24T03:00:00Z");
    expect(ndaExpiryReminder("2026-11-23T00:00:00Z", now)).toMatchObject({
      level: "expired", days: -1,
    });
    expect(ndaExpiryReminder("2026-11-24", now)).toMatchObject({ level: "soon", days: 0 });
    expect(ndaExpiryReminder("2026-12-01", now)).toMatchObject({ level: "soon", days: 7 });
    expect(ndaExpiryReminder("2026-12-24", now)).toMatchObject({ level: "soon", days: 30 });
    expect(ndaExpiryReminder("2026-12-25", now)).toBeNull();
  });
  it("does not infer expiry from absent or invalid formal NDA dates", () => {
    expect(ndaExpiryReminder(null)).toBeNull();
    expect(ndaExpiryReminder("none")).toBeNull();
  });
});

describe("Canonical NDA validity labels", () => {
  const now = new Date("2026-12-09T03:00:00Z");
  it.each([
    ["2027-01-09", "active", 31],
    ["2027-01-08", "expiring", 30],
    ["2026-12-10", "expiring", 1],
    ["2026-12-09", "today", 0],
    ["2026-12-08", "expired", -1],
  ] as const)("labels %s from WIB calendar days", (expiresAt, status, days) => {
    expect(resolveNdaValidity({ expiresAt, validityType: "fixed" }, now)).toEqual({ status, days, type: "fixed" });
  });
  it("distinguishes no expiry confirmed from missing or invalid data", () => {
    expect(resolveNdaValidity({ expiresAt: null, validityType: "indefinite" }, now).status).toBe("indefinite");
    expect(resolveNdaValidity({ expiresAt: null }, now).status).toBe("unknown");
    expect(resolveNdaValidity({ expiresAt: "2026-02-30" }, now).status).toBe("unknown");
  });
  it("marks future effective dates pending and changes at midnight WIB, not UTC", () => {
    expect(resolveNdaValidity({ effectiveAt: "2026-12-10", validityType: "indefinite" }, now).status).toBe("pending");
    expect(resolveNdaValidity({ expiresAt: "2026-12-09" }, new Date("2026-12-09T16:59:59Z")).status).toBe("today");
    expect(resolveNdaValidity({ expiresAt: "2026-12-09" }, new Date("2026-12-09T17:00:00Z")).status).toBe("expired");
  });
  it("shows multiple agreements separately without changing stakeholder implementation status", () => {
    expect(ndaValidityCounts([{ expiresAt: "2026-12-08" }, { validityType: "indefinite" }], now)).toEqual({ expired: 1, indefinite: 1 });
    expect(ndaValidityCounts([], now)).toEqual({ missing: 1 });
  });
});
