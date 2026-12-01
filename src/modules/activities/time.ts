const jakartaTimeZone = "Asia/Jakarta";
const dateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: jakartaTimeZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const dateTimeFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: jakartaTimeZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function dateTimeParts(date: Date): Record<string, number> {
  return Object.fromEntries(
    dateTimeFormatter.formatToParts(date)
      .filter(({ type }) => type !== "literal")
      .map(({ type, value }) => [type, Number(value)]),
  );
}

export function jakartaDateTimeToUtc(date: string, time: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const targetEpoch = Date.UTC(year, month - 1, day, hour, minute);
  const candidate = new Date(targetEpoch);
  const local = dateTimeParts(candidate);
  const representedEpoch = Date.UTC(
    local.year,
    local.month - 1,
    local.day,
    local.hour,
    local.minute,
    local.second,
  );
  const result = new Date(targetEpoch + targetEpoch - representedEpoch);
  const verified = dateTimeParts(result);
  if (
    verified.year !== year ||
    verified.month !== month ||
    verified.day !== day ||
    verified.hour !== hour ||
    verified.minute !== minute
  ) {
    return null;
  }
  return result;
}

export function utcToJakartaDateTime(value: string | Date): { date: string; time: string } {
  const instant = value instanceof Date ? value : new Date(value);
  const parts = dateTimeParts(instant);
  return {
    date: dateFormatter.format(instant),
    time: `${String(parts.hour).padStart(2, "0")}:${String(parts.minute).padStart(2, "0")}`,
  };
}

export function jakartaDateToUtc(date: string): Date | null {
  return jakartaDateTimeToUtc(date, "00:00");
}

export function addCalendarDays(date: string, amount: number): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + amount)).toISOString().slice(0, 10);
}

export function formatJakartaDateTime(value: string, options: Intl.DateTimeFormatOptions = {}): string {
  const instant = new Date(value);
  if (Object.keys(options).length > 0) {
    return new Intl.DateTimeFormat("id-ID", { timeZone: jakartaTimeZone, ...options }).format(instant);
  }
  const parts = dateTimeParts(instant);
  const pad = (number: number) => String(number).padStart(2, "0");
  return `${pad(parts.day)}-${pad(parts.month)}-${String(parts.year).padStart(4, "0")} ${pad(parts.hour)}.${pad(parts.minute)} WIB`;
}

export function getJakartaToday(): string {
  return dateFormatter.format(new Date());
}

/** An activity with no end is a point event on its start date, not an
 * indefinite multi-day activity. Ended intervals retain exclusive end. */
export function activityCoversJakartaDate(startsAt: string, endsAt: string | null, date: string): boolean {
  const start = jakartaDateToUtc(date);
  const nextDay = jakartaDateToUtc(addCalendarDays(date, 1));
  if (!start || !nextDay) return false;
  const begins = new Date(startsAt);
  return begins < nextDay && (endsAt ? new Date(endsAt) > start : begins >= start);
}
