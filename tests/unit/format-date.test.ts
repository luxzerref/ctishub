import { describe, expect, it } from "vitest";

import { formatIndonesianDate } from "@/lib/format-date";

describe("formatIndonesianDate", () => {
  it("formats a date in the CTIS operational timezone", () => {
    expect(formatIndonesianDate(new Date("2026-10-09T00:00:00.000Z"))).toBe("09 Oktober 2026");
  });
});
