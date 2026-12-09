/** Calendar-day labels for formal NDA records, not merely linked PDF files. */
export function jakartaToday(now = new Date()): string {
  return new Date(now.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export const ndaValidityTypes = ["fixed", "indefinite", "unknown"] as const;
export type NdaValidityType = (typeof ndaValidityTypes)[number];
export const ndaValidityLabels = {
  active: "Aktif", expiring: "Segera berakhir", today: "Berakhir hari ini",
  expired: "Kedaluwarsa", indefinite: "Tanpa batas waktu",
  unknown: "Belum diketahui", pending: "Belum berlaku", missing: "Belum ada NDA", not_selected: "Belum dipilih",
} as const;
export type NdaValidityStatus = Exclude<keyof typeof ndaValidityLabels, "missing" | "not_selected">;
export type NdaValidityFilter = keyof typeof ndaValidityLabels;
export const ndaValidityFilters = Object.keys(ndaValidityLabels) as NdaValidityFilter[];

type DateValue = Date | string | null | undefined;
function day(value: DateValue): string | null {
  if (!value) return null;
  const text = value instanceof Date ? (Number.isFinite(value.getTime()) ? value.toISOString().slice(0, 10) : "") : value.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const date = new Date(text + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === text ? text : null;
}
export function normalizeNdaValidityType(type: string | null | undefined, expiresAt: DateValue): NdaValidityType {
  // Compatibility with legacy writers and fixtures that only provide expiresAt.
  return day(expiresAt) ? "fixed" : type === "indefinite" && !expiresAt ? "indefinite" : "unknown";
}
export function resolveNdaValidity(
  record: { effectiveAt?: DateValue; expiresAt?: DateValue; validityType?: string | null },
  now = new Date(),
): { status: NdaValidityStatus; days: number | null; type: NdaValidityType } {
  const today = jakartaToday(now);
  const effective = day(record.effectiveAt);
  const expiry = day(record.expiresAt);
  const type = normalizeNdaValidityType(record.validityType, record.expiresAt);
  const days = expiry ? Math.round((Date.parse(expiry + "T00:00:00Z") - Date.parse(today + "T00:00:00Z")) / 86_400_000) : null;
  if (effective && effective > today) return { status: "pending", days, type };
  if (days !== null) return { status: days < 0 ? "expired" : days === 0 ? "today" : days <= 30 ? "expiring" : "active", days, type };
  return { status: type === "indefinite" ? "indefinite" : "unknown", days: null, type };
}
export function ndaValidityCounts(
  records: readonly { effectiveAt?: DateValue; expiresAt?: DateValue; validityType?: string | null }[],
  now = new Date(),
): Partial<Record<NdaValidityFilter, number>> {
  if (!records.length) return { missing: 1 };
  const counts: Partial<Record<NdaValidityFilter, number>> = {};
  for (const record of records) {
    const { status } = resolveNdaValidity(record, now);
    counts[status] = (counts[status] ?? 0) + 1;
  }
  return counts;
}
export function ndaExpiryReminder(
  expiresAt: string | null,
  now = new Date(),
): { level: "expired" | "soon"; days: number; message: string } | null {
  const date = day(expiresAt);
  if (!date) return null;
  const { days } = resolveNdaValidity({ expiresAt: date }, now);
  if (days === null || days > 30) return null;
  if (days < 0) return { level: "expired", days,
    message: "NDA sudah kedaluwarsa sejak " + date + ". Periksa perpanjangan atau pembaruan persetujuan." };
  return { level: "soon", days, message: days === 0 ? "NDA berakhir hari ini. Tinjau perpanjangan."
    : "NDA akan berakhir dalam " + days + " hari (" + date + ")." };
}
