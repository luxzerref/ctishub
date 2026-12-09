import { activityStatuses, type ActivityStatus } from "@/modules/activities/contract";
import { addCalendarDays, jakartaDateToUtc } from "@/modules/activities/time";

type CalendarActivity = { id: string; starts_at: string; ends_at: string | null; status: string };
export type CalendarDateRange = { from: string; to: string };
export function calendarYearRanges(year: string): CalendarDateRange[] {
  return [
    { from: year + "-01-01", to: year + "-04-01" },
    { from: year + "-04-01", to: year + "-07-01" },
    { from: year + "-07-01", to: year + "-10-01" },
    { from: year + "-10-01", to: String(Number(year) + 1).padStart(4, "0") + "-01-01" },
  ];
}

// A multi-day activity may overlap two quarterly queries. Retain one record.
export function mergeCalendarActivities<T extends CalendarActivity>(pages: readonly (readonly T[])[]): T[] {
  return [...new Map(pages.flatMap(page => page.map(item => [item.id, item] as const))).values()]
    .sort((left, right) => Date.parse(left.starts_at) - Date.parse(right.starts_at) || left.id.localeCompare(right.id));
}
export type CalendarYearDay = {
  date: string;
  total: number;
  statuses: ActivityStatus[];
};
export type CalendarYearMonth = {
  firstDate: string;
  offset: number;
  days: CalendarYearDay[];
  total: number;
};

// Precompute WIB day boundaries once. End timestamps are exclusive, and an
// activity without an end belongs only to its start day (same as month/week).
export function buildCalendarYear(year: string, activities: readonly CalendarActivity[]): CalendarYearMonth[] {
  const unique = mergeCalendarActivities([activities]);
  const intervals = unique.map(item => ({
    id: item.id, start: Date.parse(item.starts_at),
    end: item.ends_at === null ? null : Date.parse(item.ends_at), status: item.status,
  }));
  return Array.from({ length: 12 }, (_, index) => {
    const firstDate = year + "-" + String(index + 1).padStart(2, "0") + "-01";
    const nextDate = index === 11 ? String(Number(year) + 1).padStart(4, "0") + "-01-01"
      : year + "-" + String(index + 2).padStart(2, "0") + "-01";
    const length = Math.round((Date.parse(nextDate) - Date.parse(firstDate)) / 86_400_000);
    const offset = (new Date(firstDate + "T00:00:00Z").getUTCDay() + 6) % 7;
    const monthIds = new Set<string>();
    const days = Array.from({ length }, (_, day) => {
      const date = addCalendarDays(firstDate, day);
      const from = jakartaDateToUtc(date)?.getTime();
      const to = jakartaDateToUtc(addCalendarDays(date, 1))?.getTime();
      const statuses = new Set<string>();
      let total = 0;
      if (from !== undefined && to !== undefined) {
        for (const interval of intervals) {
          if (interval.start < to && (interval.end === null ? interval.start >= from : interval.end > from)) {
            total += 1;
            monthIds.add(interval.id);
            statuses.add(interval.status);
          }
        }
      }
      return { date, total, statuses: activityStatuses.filter(status => statuses.has(status)) };
    });
    return { firstDate, offset, days, total: monthIds.size };
  });
}
