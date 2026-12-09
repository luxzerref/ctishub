/** Annual Indonesian national holidays and joint leave, maintained locally.
 * Source: official annual SKB 3 Menteri schedules; see docs/qa-calendar-holidays.md.
 * No inferred religious dates, external service, local/agency-specific leave,
 * or ad hoc election holidays. Coverage is intentionally explicit.
 */
type HolidayYear = { national: Record<string, string>; leave: Record<string, string> };
const holidayDates: Readonly<Record<string, HolidayYear>> = {
  "2024": {
    "national": {
      "01-01": "Tahun Baru Masehi",
      "02-08": "Isra Mikraj",
      "02-10": "Imlek",
      "03-11": "Nyepi",
      "03-29": "Wafat Yesus Kristus",
      "03-31": "Paskah",
      "04-10": "Idul Fitri",
      "04-11": "Idul Fitri",
      "05-01": "Hari Buruh",
      "05-09": "Kenaikan Yesus Kristus",
      "05-23": "Waisak",
      "06-01": "Hari Lahir Pancasila",
      "06-17": "Idul Adha",
      "07-07": "Tahun Baru Islam",
      "08-17": "Kemerdekaan RI",
      "09-16": "Maulid Nabi Muhammad",
      "12-25": "Natal"
    },
    "leave": {
      "02-09": "Imlek",
      "03-12": "Nyepi",
      "04-08": "Idul Fitri",
      "04-09": "Idul Fitri",
      "04-12": "Idul Fitri",
      "04-15": "Idul Fitri",
      "05-10": "Kenaikan Yesus Kristus",
      "05-24": "Waisak",
      "06-18": "Idul Adha",
      "12-26": "Natal"
    }
  },
  "2025": {
    "national": {
      "01-01": "Tahun Baru Masehi",
      "01-27": "Isra Mikraj",
      "01-29": "Imlek",
      "03-29": "Nyepi",
      "03-31": "Idul Fitri",
      "04-01": "Idul Fitri",
      "04-18": "Wafat Yesus Kristus",
      "04-20": "Paskah",
      "05-01": "Hari Buruh",
      "05-12": "Waisak",
      "05-29": "Kenaikan Yesus Kristus",
      "06-01": "Hari Lahir Pancasila",
      "06-06": "Idul Adha",
      "06-27": "Tahun Baru Islam",
      "08-17": "Kemerdekaan RI",
      "09-05": "Maulid Nabi Muhammad",
      "12-25": "Natal"
    },
    "leave": {
      "01-28": "Imlek",
      "03-28": "Nyepi",
      "04-02": "Idul Fitri",
      "04-03": "Idul Fitri",
      "04-04": "Idul Fitri",
      "04-07": "Idul Fitri",
      "05-13": "Waisak",
      "05-30": "Kenaikan Yesus Kristus",
      "06-09": "Idul Adha",
      "08-18": "HUT ke-80 RI",
      "12-26": "Natal"
    }
  },
  "2026": {
    "national": {
      "01-01": "Tahun Baru Masehi",
      "01-16": "Isra Mikraj",
      "02-17": "Imlek",
      "03-19": "Nyepi",
      "03-21": "Idul Fitri",
      "03-22": "Idul Fitri",
      "04-03": "Wafat Yesus Kristus",
      "04-05": "Paskah",
      "05-01": "Hari Buruh",
      "05-14": "Kenaikan Yesus Kristus",
      "05-27": "Idul Adha",
      "05-31": "Waisak",
      "06-01": "Hari Lahir Pancasila",
      "06-16": "Tahun Baru Islam",
      "08-17": "Kemerdekaan RI",
      "08-25": "Maulid Nabi Muhammad",
      "12-25": "Natal"
    },
    "leave": {
      "02-16": "Imlek",
      "03-18": "Nyepi",
      "03-20": "Idul Fitri",
      "03-23": "Idul Fitri",
      "03-24": "Idul Fitri",
      "05-15": "Kenaikan Yesus Kristus",
      "05-28": "Idul Adha",
      "12-24": "Natal"
    }
  },
  "2027": {
    "national": {
      "01-01": "Tahun Baru Masehi",
      "01-05": "Isra Mikraj",
      "02-06": "Imlek",
      "03-08": "Nyepi",
      "03-10": "Idul Fitri",
      "03-11": "Idul Fitri",
      "03-26": "Wafat Yesus Kristus",
      "03-28": "Paskah",
      "05-01": "Hari Buruh",
      "05-06": "Kenaikan Yesus Kristus",
      "05-17": "Idul Adha",
      "05-20": "Waisak",
      "06-01": "Hari Lahir Pancasila",
      "06-06": "Tahun Baru Islam",
      "08-15": "Maulid Nabi Muhammad",
      "08-17": "Kemerdekaan RI",
      "12-25": "Natal",
      "12-26": "Isra Mikraj"
    },
    "leave": {
      "02-05": "Imlek",
      "03-09": "Idul Fitri",
      "03-12": "Idul Fitri",
      "03-15": "Idul Fitri",
      "03-25": "Wafat Yesus Kristus",
      "05-18": "Idul Adha",
      "05-19": "Waisak",
      "12-24": "Natal"
    }
  }
};
export const calendarHolidayYears = Object.freeze(Object.keys(holidayDates));
export type CalendarDayKind = "weekend" | "national" | "leave";
export function isCalendarWeekend(date: string): boolean {
  const weekday = new Date(date + "T00:00:00Z").getUTCDay();
  return weekday === 0 || weekday === 6;
}
export function calendarDayMarker(date: string): { kind: CalendarDayKind; label: string } | null {
  const year = holidayDates[date.slice(0, 4)];
  const key = date.slice(5);
  const holiday = year?.national[key];
  const leave = year?.leave[key];
  if (holiday) return { kind: "national", label: "Libur nasional · " + holiday };
  if (leave) return { kind: "leave", label: "Cuti bersama · " + leave };
  return isCalendarWeekend(date) ? { kind: "weekend", label: "Akhir pekan" } : null;
}
export function calendarHolidayCoverage(year: string): boolean {
  return Object.hasOwn(holidayDates, year);
}
