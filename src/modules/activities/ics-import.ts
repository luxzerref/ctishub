import { createHash } from "node:crypto";

import { maxIcsBytes, maxIcsEvents } from "@/modules/activities/ics-import-shared";
export { maxIcsBytes, maxIcsEvents } from "@/modules/activities/ics-import-shared";
export type IcsStatus = "ready" | "duplicate" | "invalid";
export type IcsPreviewRow = {
  row: number;
  title: string;
  starts_at: string | null;
  ends_at: string | null;
  all_day: boolean;
  description: string | null;
  location: string | null;
  status: IcsStatus;
  message: string;
  suggested_activity_type?: string | null;
  classification_message?: string;
};
export type IcsCandidate = IcsPreviewRow & { code: string | null; activity_type_hint: string | null; category_hints: string[] };

export class IcsImportError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
    this.name = "IcsImportError";
  }
}

type Property = { value: string; params: Map<string, string> };
type Event = Map<string, Property[]>;
const issue = (message: string): never => {
  throw new Error(message);
};
function badCalendar(): never {
  throw new IcsImportError(400, "INVALID_ICS", "File bukan kalender iCalendar 2.0 yang valid.");
}
function decodeText(text: string): string {
  return text.replace(/\\([nN,;\\])/g, (_, c: string) => c.toLowerCase() === "n" ? "\n" : c).trim();
}

// Find the first colon outside a quoted parameter (e.g. ALTREP="cid:...").
function property(line: string): { name: string; prop: Property } {
  let quoted = false;
  let colon = -1;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') quoted = !quoted;
    if (line[i] === ":" && !quoted) { colon = i; break; }
  }
  if (colon < 1) return badCalendar();
  const head = line.slice(0, colon);
  const fields = head.match(/(?:[^;"]|"[^"]*")+/g) ?? [];
  const name = (fields.shift() ?? "").toUpperCase();
  if (!/^[A-Z0-9-]+$/.test(name)) return badCalendar();
  const params = new Map<string, string>();
  for (const field of fields) {
    const eq = field.indexOf("=");
    if (eq < 1) return badCalendar();
    const key = field.slice(0, eq).toUpperCase();
    if (params.has(key)) return badCalendar();
    params.set(key, field.slice(eq + 1).replace(/^"(.*)"$/, "$1"));
  }
  return { name, prop: { value: line.slice(colon + 1), params } };
}
function single(event: Event, name: string): Property | undefined {
  const values = event.get(name);
  if (values && values.length !== 1) issue("Properti " + name + " muncul lebih dari sekali.");
  return values?.[0];
}
function text(event: Event, name: string, max: number): string | null {
  const prop = single(event, name);
  if (!prop) return null;
  if (prop.params.has("VALUE") && prop.params.get("VALUE")?.toUpperCase() !== "TEXT") {
    issue("Tipe nilai " + name + " belum didukung.");
  }
  const value = decodeText(prop.value);
  if (value.length > max) issue(name + " melebihi batas " + max + " karakter.");
  return value || null;
}

// iCalendar CATEGORIES may repeat and contain escaped commas.
function readCategories(event: Event): string[] {
  const categories = new Set<string>();
  for (const prop of event.get("CATEGORIES") ?? []) {
    const valueType = prop.params.get("VALUE")?.toUpperCase();
    if (valueType && valueType !== "TEXT") issue("Tipe nilai CATEGORIES belum didukung.");
    let part = "";
    for (let i = 0; i < prop.value.length; i++) {
      const character = prop.value[i];
      if (character === "\\" && i + 1 < prop.value.length) {
        part += character + prop.value[++i];
      } else if (character === ",") {
        const decoded = decodeText(part);
        if (decoded) categories.add(decoded);
        part = "";
      } else { part += character; }
    }
    const decoded = decodeText(part);
    if (decoded) categories.add(decoded);
  }
  if (categories.size > 16 || [...categories].some(value => value.length > 200)) {
    issue("Kategori kalender terlalu banyak atau terlalu panjang.");
  }
  return [...categories];
}

function localEpoch(formatter: Intl.DateTimeFormat, timestamp: number): number {
  const parts = Object.fromEntries(formatter.formatToParts(new Date(timestamp))
    .filter(part => part.type !== "literal").map(part => [part.type, Number(part.value)]));
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
}
function zonedInstant(wall: number, zone: string): Date {
  let formatter: Intl.DateTimeFormat;
  try {
    formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: zone, calendar: "gregory", numberingSystem: "latn",
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
    });
  } catch {
    return issue("Zona waktu tidak didukung: " + zone.slice(0, 100));
  }
  // Sample offsets around the local date; reject ambiguous or nonexistent DST times.
  const offsets = new Set<number>();
  for (const delta of [-36, -12, 0, 12, 36]) {
    const sample = wall + delta * 3600000;
    offsets.add(localEpoch(formatter, sample) - sample);
  }
  const matches = [...offsets].map(offset => wall - offset)
    .filter(epoch => localEpoch(formatter, epoch) === wall);
  if (matches.length !== 1) return issue("Waktu lokal ambigu atau tidak tersedia pada zona waktu tersebut.");
  return new Date(matches[0]);
}
function parseDate(prop: Property): { instant: Date; allDay: boolean } {
  const value = prop.value.trim();
  const zone = prop.params.get("TZID");
  const valueType = prop.params.get("VALUE")?.toUpperCase();
  const date = /^(\d{4})(\d{2})(\d{2})$/.exec(value);
  const time = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/.exec(value);
  const match = date ?? time;
  if (!match || (date && (zone || (valueType && valueType !== "DATE"))) ||
      (time && ((valueType && valueType !== "DATE-TIME") || (time[7] && zone)))) {
    return issue("Format tanggal atau zona waktu tidak valid.");
  }
  const [, y, m, d, h = "00", min = "00", s = "00"] = match;
  const year = Number(y);
  const month = Number(m);
  const day = Number(d);
  const hour = Number(h);
  const minute = Number(min);
  const second = Number(s);
  const epoch = Date.UTC(year, month - 1, day, hour, minute, second);
  const check = new Date(epoch);
  if (year < 1900 || year > 2200 || check.getUTCFullYear() !== year ||
      check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day ||
      check.getUTCHours() !== hour || check.getUTCMinutes() !== minute ||
      check.getUTCSeconds() !== second) return issue("Tanggal atau jam di luar rentang yang valid.");
  return { instant: time?.[7] ? check : zonedInstant(epoch, zone || "Asia/Jakarta"), allDay: Boolean(date) };
}

export function parseCalendarIcs(bytes: Uint8Array): IcsCandidate[] {
  if (!bytes.length || bytes.length > maxIcsBytes) {
    throw new IcsImportError(413, "FILE_SIZE", "Ukuran file harus lebih dari 0 dan maksimal 1 MiB.");
  }
  let source: string;
  try { source = new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
  catch { return badCalendar(); }
  if (source.includes("\0")) return badCalendar();
  const lines = source.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "").split("\n");
  const stack: string[] = [];
  const events: Event[] = [];
  let current: Event | null = null;
  let version = false;
  let calendarCount = 0;
  let cancelledCalendar = false;
  for (const line of lines) {
    if (!line.trim()) continue;
    if (line.includes("\r")) return badCalendar();
    const { name, prop } = property(line);
    const value = prop.value.toUpperCase();
    if (name === "BEGIN") {
      if (!stack.length && (value !== "VCALENDAR" || ++calendarCount !== 1)) return badCalendar();
      if (value === "VCALENDAR" && stack.length) return badCalendar();
      if (value === "VEVENT") {
        if (stack.length !== 1 || stack[0] !== "VCALENDAR") return badCalendar();
        if (events.length >= maxIcsEvents) {
          throw new IcsImportError(422, "TOO_MANY_EVENTS", "Maksimal 500 agenda per file. Pisahkan file yang lebih besar.");
        }
        current = new Map();
      }
      stack.push(value);
      if (stack.length > 12) return badCalendar();
    } else if (name === "END") {
      if (stack.pop() !== value) return badCalendar();
      if (value === "VEVENT" && current) { events.push(current); current = null; }
    } else {
      if (!stack.length) return badCalendar();
      if (stack.length === 1) {
        if (name === "VERSION" && value === "2.0") version = true;
        if (name === "METHOD" && value === "CANCEL") cancelledCalendar = true;
      }
      if (current && stack.length === 2 && stack[1] === "VEVENT") {
        const props = current.get(name) ?? [];
        props.push(prop);
        current.set(name, props);
      }
    }
  }
  if (stack.length || calendarCount !== 1 || !version || !events.length) return badCalendar();
  if (cancelledCalendar) throw new IcsImportError(422, "CANCEL_FILE", "File pembatalan tidak dapat diimpor sebagai kegiatan baru.");

  const rows: IcsCandidate[] = events.map((event, index) => {
    const result: IcsCandidate = {
      row: index + 1, code: null, title: "Agenda " + (index + 1),
      starts_at: null, ends_at: null, all_day: false, description: null, location: null,
      status: "ready", message: "Siap diimpor.", activity_type_hint: null, category_hints: [],
    };
    try {
      const uid = text(event, "UID", 1024);
      if (!uid) issue("UID agenda tidak tersedia.");
      result.code = "ICS-" + createHash("sha256").update(uid!).digest("hex");
      const title = text(event, "SUMMARY", 200);
      if (title) result.title = title;
      if (!title) issue("Judul SUMMARY tidak tersedia.");
      if (["RRULE", "RDATE", "EXDATE", "EXRULE", "RECURRENCE-ID"].some(key => event.has(key))) {
        issue("Agenda berulang atau pengecualian seri belum didukung.");
      }
      if (single(event, "STATUS")?.value.toUpperCase() === "CANCELLED") issue("Agenda sudah dibatalkan.");
      if (event.has("DURATION")) issue("DURATION belum didukung; gunakan DTEND.");
      const startProp = single(event, "DTSTART");
      if (!startProp) issue("DTSTART tidak tersedia.");
      const start = parseDate(startProp!);
      const endProp = single(event, "DTEND");
      const end = endProp ? parseDate(endProp) : null;
      if (end && end.allDay !== start.allDay) issue("Tipe DTSTART dan DTEND berbeda.");
      const endInstant = end?.instant ?? (start.allDay ? new Date(start.instant.getTime() + 86400000) : null);
      if (endInstant && endInstant <= start.instant) issue("Waktu selesai harus setelah waktu mulai.");
      result.starts_at = start.instant.toISOString();
      result.ends_at = endInstant?.toISOString() ?? null;
      result.all_day = start.allDay;
      result.description = text(event, "DESCRIPTION", 8000);
      result.location = text(event, "LOCATION", 300);
      result.activity_type_hint = text(event, "X-CTIS-ACTIVITY-TYPE", 200);
      result.category_hints = readCategories(event);
    } catch (error) {
      result.status = "invalid";
      result.message = error instanceof Error ? error.message : "Agenda tidak valid.";
    }
    return result;
  });
  // Repeated UIDs can be recurrence exceptions or conflicting revisions.
  // Never select one arbitrarily, including when one event in the group is invalid.
  const counts = new Map<string, number>();
  for (const row of rows) if (row.code) counts.set(row.code, (counts.get(row.code) ?? 0) + 1);
  const seen = new Set<string>();
  for (const row of rows) {
    if (row.code && (counts.get(row.code) ?? 0) > 1) {
      row.status = "invalid";
      row.message = "UID berulang dalam file; periksa seri atau revisi agenda.";
    }
    if (row.status !== "ready") continue;
    const key = row.title.toLowerCase() + "\0" + row.starts_at;
    if (seen.has(key)) { row.status = "duplicate"; row.message = "Judul dan waktu mulai sama dengan agenda sebelumnya dalam file."; }
    seen.add(key);
  }
  return rows;
}
