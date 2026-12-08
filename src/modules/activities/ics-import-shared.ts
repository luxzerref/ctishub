import { addCalendarDays, jakartaDateToUtc, utcToJakartaDateTime } from "@/modules/activities/time";
import { activityStatuses, activityTypes, activityTypeLabels, type ActivityStatus } from "@/modules/activities/contract";
import { resolveReferenceAlias, type ReferenceLookupChoice } from "@/modules/reference/resolve";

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

type IcsTypeHints = { title: string; activity_type_hint: string | null; category_hints: readonly string[] };

// Only try known equivalent names when the original code or label does not resolve.
// Do not invent a Master Data code or choose arbitrarily between different options.
const equivalentTypeNames: Record<string, readonly string[]> = {
  BIMTEK: ["Bimtek"],
  RAPAT_KOORDINASI: ["Rapat", "Koordinasi"],
  ONBOARDING: ["Kickoff", "Kick-off", "Kickoff Meeting", "Kick Off Meeting"],
  LAINNYA: ["Other", "Lain-lain", "Lain lain"],
};
function resolveTypeHint(hint: string, choices: readonly ReferenceLookupChoice[]): string | null {
  const direct = resolveReferenceAlias(hint, choices);
  if (direct) return direct;
  const key = hint.trim().toLocaleLowerCase("id-ID");
  const legacy = activityTypes.find(code =>
    [code, activityTypeLabels[code], ...(equivalentTypeNames[code] ?? [])]
      .some(value => value.toLocaleLowerCase("id-ID") === key));
  if (!legacy) return null;
  const canonical = [legacy, activityTypeLabels[legacy]]
    .map(value => resolveReferenceAlias(value, choices)).filter((value): value is string => Boolean(value));
  const canonicalCodes = [...new Set(canonical)];
  if (canonicalCodes.length) return canonicalCodes.length === 1 ? canonicalCodes[0] : null;
  const alternatives = [...new Set((equivalentTypeNames[legacy] ?? [])
    .map(value => resolveReferenceAlias(value, choices)).filter((value): value is string => Boolean(value)))];
  return alternatives.length === 1 ? alternatives[0] : null;
}
export function resolveIcsActivityType(row: IcsTypeHints, choices: readonly ReferenceLookupChoice[]): {
  code: string | null; message: string;
} {
  const explicit = [row.activity_type_hint ?? "", ...row.category_hints].filter(Boolean);
  const hints = explicit.length ? explicit : [suggestIcsActivityType(row.title)];
  const matches = [...new Set(hints.map(hint => resolveTypeHint(hint, choices))
    .filter((value): value is string => Boolean(value)))];
  if (matches.length === 1) {
    return { code: matches[0], message: explicit.length ? "Kategori file cocok dengan Master Data." : "Saran berdasarkan judul." };
  }
  if (matches.length > 1) return { code: null, message: "Kategori file cocok dengan beberapa jenis yang berbeda. Pilih jenis secara manual." };
  if (!explicit.length) {
    const fallback = resolveTypeHint("LAINNYA", choices);
    if (fallback) return { code: fallback, message: "Jenis spesifik belum cocok; gunakan Lainnya jika sesuai." };
  }
  return { code: null, message: "Jenis belum cocok dengan Master Data aktif: " + hints.join(" / ").slice(0, 300) };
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
