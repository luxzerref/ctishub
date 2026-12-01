import { describe, expect, it, vi } from "vitest";
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
import { parseActivityMutation } from "@/modules/activities/mutations";
import { activityCoversJakartaDate, formatJakartaDateTime } from "@/modules/activities/time";
import { readFileSync } from "node:fs";

describe("Incomplete activity planning details", () => {
  it("allows a minimum activity and explicit clearing of optional fields", () => {
    const start = "2026-12-15T02:00:00.000Z";
    expect(parseActivityMutation({ title: "Rapat", activity_type: "BIMTEK", starts_at: start, status: "SCHEDULED" }))
      .toMatchObject({ title: "Rapat", startsAt: new Date(start) });
    expect(parseActivityMutation({ ends_at: null, pic_name: "", method: "" }, true))
      .toEqual({ endsAt: null, picName: null, method: null });
    expect(() => parseActivityMutation({ method: "OTHER" }, true)).toThrow("INVALID_FIELD");
    expect(() => parseActivityMutation({ title: "Rapat", activity_type: "BIMTEK", starts_at: start })).toThrow("REQUIRED_FIELD");
  });
  it("formats WIB without changing stored UTC instants", () => {
    expect(formatJakartaDateTime("2026-12-15T02:00:00.000Z")).toBe("15-12-2026 09.00 WIB");
    expect(formatJakartaDateTime("2026-12-14T19:00:00.000Z")).toBe("15-12-2026 02.00 WIB");
  });
  it("shows unknown-end events only on the start date, including midnight", () => {
    const start = "2026-12-14T17:00:00.000Z";
    expect(activityCoversJakartaDate(start, null, "2026-12-15")).toBe(true);
    expect(activityCoversJakartaDate(start, null, "2026-12-14")).toBe(false);
    expect(activityCoversJakartaDate(start, null, "2026-12-16")).toBe(false);
    expect(activityCoversJakartaDate(start, "2026-12-15T17:00:00.000Z", "2026-12-16")).toBe(false);
    expect(activityCoversJakartaDate(start, "2026-12-15T18:00:00.000Z", "2026-12-16")).toBe(true);
  });
  it("relaxes only three columns without rewriting existing activity data", () => {
    const sql = readFileSync("prisma/migrations/20261201080000_activity_optional_details/migration.sql", "utf8");
    for (const column of ["endsAt", "picName", "method"]) expect(sql).toContain('ALTER COLUMN "' + column + '" DROP NOT NULL');
    expect(sql).not.toMatch(/\b(DELETE|TRUNCATE|UPDATE|DROP TABLE|DROP COLUMN)\b/i);
  });
});
