import { describe, expect, it } from "vitest";
import { calendarDayMarker, calendarHolidayCoverage, calendarHolidayYears, isCalendarWeekend } from "@/modules/activities/calendar-holidays";
import { addCalendarDays } from "@/modules/activities/time";

describe("Calendar holiday markers", () => {
  it("marks Saturdays and Sundays independent of the supported holiday years", () => {
    expect(isCalendarWeekend("2026-12-12")).toBe(true);
    expect(isCalendarWeekend("2026-12-13")).toBe(true);
    expect(calendarDayMarker("2026-12-11")).toBeNull();
    expect(calendarDayMarker("2028-01-08")).toEqual({ kind: "weekend", label: "Akhir pekan" });
    expect(calendarDayMarker("2028-01-10")).toBeNull();
  });
  it("distinguishes annual national holidays from joint leave", () => {
    expect(calendarDayMarker("2026-12-25")).toEqual({ kind: "national", label: "Libur nasional · Natal" });
    expect(calendarDayMarker("2026-12-24")).toEqual({ kind: "leave", label: "Cuti bersama · Natal" });
    expect(calendarDayMarker("2025-08-18")?.kind).toBe("leave");
    expect(calendarDayMarker("2027-12-26")?.kind).toBe("national");
  });
  it("keeps the specific holiday label when it falls on the weekend", () => {
    expect(isCalendarWeekend("2026-03-21")).toBe(true);
    expect(calendarDayMarker("2026-03-21")?.label).toBe("Libur nasional · Idul Fitri");
  });
  it("does not imply coverage for unpublished or unsupported years", () => {
    expect(calendarHolidayYears).toEqual(["2024", "2025", "2026", "2027"]);
    expect(calendarHolidayCoverage("2027")).toBe(true);
    expect(calendarHolidayCoverage("2028")).toBe(false);
    expect(calendarHolidayCoverage("2023")).toBe(false);
  });
  it.each([["2024",17,10],["2025",17,11],["2026",17,8],["2027",18,8]] as const)("matches annual schedule counts for %s", (year, national, leave) => {
    let day = year + "-01-01";
    const counts = { national: 0, leave: 0 };
    while (day.startsWith(year)) {
      const marker = calendarDayMarker(day);
      if (marker?.kind === "national" || marker?.kind === "leave") counts[marker.kind]++;
      day = addCalendarDays(day, 1);
    }
    expect(counts).toEqual({ national, leave });
  });
});
