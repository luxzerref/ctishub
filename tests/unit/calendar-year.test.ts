import { describe, expect, it } from "vitest";
import { buildCalendarYear, calendarYearRanges, mergeCalendarActivities } from "@/modules/activities/calendar-year";
import { jakartaDateToUtc } from "@/modules/activities/time";

const event = (id: string, start: string, end: string | null, status = "SCHEDULED") => ({
  id, starts_at: jakartaDateToUtc(start)!.toISOString(), ends_at: end ? jakartaDateToUtc(end)!.toISOString() : null, status,
});

describe("Annual activity calendar", () => {
  it.each(["2024", "2026"])("requests four contiguous bounded WIB ranges for %s", year => {
    const ranges = calendarYearRanges(year);
    expect(ranges).toHaveLength(4);
    expect(ranges[0].from).toBe(year + "-01-01");
    expect(ranges[3].to).toBe(String(Number(year) + 1) + "-01-01");
    for (let index = 0; index < ranges.length; index++) {
      const { from, to } = ranges[index];
      const duration = jakartaDateToUtc(to)!.getTime() - jakartaDateToUtc(from)!.getTime();
      expect(duration / 86_400_000).toBeLessThanOrEqual(93);
      expect(duration).toBeGreaterThan(0);
      if (index > 0) expect(from).toBe(ranges[index - 1].to);
    }
  });
  it("handles leap years and Monday-first alignment", () => {
    const leap = buildCalendarYear("2024", []);
    const normal = buildCalendarYear("2026", []);
    expect(leap).toHaveLength(12);
    expect(leap[0].offset).toBe(0);
    expect(leap[1].days).toHaveLength(29);
    expect(normal[1].days).toHaveLength(28);
    expect(leap.flatMap(month => month.days)).toHaveLength(366);
    expect(normal.flatMap(month => month.days)).toHaveLength(365);
  });
  it("deduplicates an event crossing quarterly query boundaries", () => {
    const a = event("a", "2026-03-31", "2026-04-03");
    const b = event("b", "2026-04-01", null);
    const merged = mergeCalendarActivities([[a], [a, b], []]);
    expect(merged.map(item => item.id)).toEqual(["a", "b"]);
    const months = buildCalendarYear("2026", merged);
    expect(months[2].total).toBe(1);
    expect(months[3].total).toBe(2);
    expect(months[3].days[0].total).toBe(2);
    expect(months[3].days[1].total).toBe(1);
    expect(months[3].days[2].total).toBe(0);
  });
  it("counts each record once per month and marks all represented statuses", () => {
    const a = event("a", "2026-12-08", "2026-12-10");
    const b = event("b", "2026-12-09", null, "COMPLETED");
    const c = event("c", "2026-12-09", null, "CANCELLED");
    const d = event("d", "2026-12-09", null, "ONGOING");
    const december = buildCalendarYear("2026", [a, a, b, c, d])[11];
    expect(december.total).toBe(4);
    expect(december.days[7].total).toBe(1);
    expect(december.days[8]).toMatchObject({ total: 4, statuses: ["SCHEDULED", "ONGOING", "COMPLETED", "CANCELLED"] });
    expect(december.days[9].total).toBe(0);
  });
  it("uses WIB and exclusive ends for activities crossing the year boundary", () => {
    const prior = event("prior", "2025-12-31", "2026-01-01");
    const cross = event("cross", "2025-12-31", "2026-01-02");
    const point = { id: "point", starts_at: "2025-12-31T17:00:00.000Z", ends_at: null, status: "COMPLETED" };
    const jan = buildCalendarYear("2026", [prior, cross, point])[0];
    expect(jan.total).toBe(2);
    expect(jan.days[0]).toMatchObject({ date: "2026-01-01", total: 2, statuses: ["SCHEDULED", "COMPLETED"] });
    expect(jan.days[1].total).toBe(0);
  });
});
