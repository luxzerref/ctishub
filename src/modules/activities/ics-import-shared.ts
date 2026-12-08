import { addCalendarDays, jakartaDateToUtc, utcToJakartaDateTime } from "@/modules/activities/time";
import { activityStatuses, type ActivityStatus } from "@/modules/activities/contract";

export const maxIcsBytes = 1024 * 1024;
export const maxIcsEvents = 500;
export const maxIcsSelections = 200;
export type IcsSelection = { row: number; activity_type: string; status: ActivityStatus };

export function suggestIcsActivityType(title: string): string {
  const value = title.toLowerCase();
  const rules: [RegExp, string][] = [
    [/\b(?:bimtek|bimbingan teknis)\b/, "BIMTEK"],
    [/\bkick[\s-]*o(?:f)+\b/, "ONBOARDING"],
    [/\basistensi\b/, "ASISTENSI"],
    [/\b(?:sosialisasi|diseminasi)\b/, "SOSIALISASI"],
    [/\bevaluasi\b/, "EVALUASI"],
    [/\b(?:rapat|diskusi|pembahasan)\b/, "RAPAT_KOORDINASI"],
  ];
  const matches = rules.filter(([rule]) => rule.test(value));
  return matches.length === 1 ? matches[0][1] : "LAINNYA";
}

// A deliberately conservative same-day duplicate hint. Never changes stored titles.
export function comparableIcsTitle(value: string): string {
  return value.normalize("NFKC").toLowerCase()
    .replace(/^\s*\d+[.)]\s*/, "")
    .replace(/\(\s*(?:daring|luring|online|offline|hybrid)\s*\)\s*$/i, "")
    .replace(/\bbimbingan\s+teknis\b|\bbimtek\b/g, "bimbingan teknis")
    .replace(/^(bimbingan teknis)\s+(?:ctis\s+)?(?:pada\s+)?/, "$1 ")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}
export function isIcsSelection(value: unknown): value is IcsSelection {
  if (typeof value !== "object" || !value || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  return Object.keys(row).length === 3 && typeof row.row === "number" &&
    Number.isSafeInteger(row.row) && row.row >= 1 && row.row <= maxIcsEvents &&
    typeof row.activity_type === "string" && /^[A-Z][A-Z0-9_]{1,63}$/.test(row.activity_type) &&
    typeof row.status === "string" && (activityStatuses as readonly string[]).includes(row.status);
}
export function icsStorageCode(code: string, allDay: boolean): string {
  return allDay ? code.replace(/^ICS-/, "ICS-DATE-") : code;
}
export function isImportedAllDay(code: string | null | undefined, starts: Date, ends: Date | null): boolean {
  if (!code?.startsWith("ICS-DATE-") || !ends || ends <= starts) return false;
  // If a user subsequently edits the interval to have actual hours, show them.
  return jakartaDateToUtc(utcToJakartaDateTime(starts).date)?.getTime() === starts.getTime() &&
    jakartaDateToUtc(utcToJakartaDateTime(ends).date)?.getTime() === ends.getTime();
}
export function formatIcsDay(value: string, exclusiveEnd = false): string {
  const localDate = utcToJakartaDateTime(value).date;
  return (exclusiveEnd ? addCalendarDays(localDate, -1) : localDate).split("-").reverse().join("-");
}
