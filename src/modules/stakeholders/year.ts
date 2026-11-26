/** Date precision is explicit for new records; null means legacy/unspecified. */
export type StakeholderDatePrecision = "year" | "day" | null;
export type StakeholderDateMode = "year" | "day";

export function isStakeholderYear(value: unknown): value is string {
  return typeof value === "string" && /^[1-9][0-9]{3}$/.test(value);
}

export function stakeholderYearInput(value: string | null): string {
  return value && /^\d{4}/.test(value) ? value.slice(0, 4) : "";
}

export function stakeholderYearDisplay(value: string | null): string {
  return stakeholderYearInput(value) || "—";
}

/**
 * For legacy records without precision metadata, a January 1 sentinel is
 * ambiguous and MUST NOT be represented as a known exact date.
 */
export function stakeholderDateMode(
  value: string | null,
  precision: StakeholderDatePrecision = null,
): StakeholderDateMode {
  if (precision === "year" || precision === "day") return precision;
  if (!value || value.slice(5, 10) === "-01-01") return "year";
  return "day";
}

export function stakeholderDateInput(
  value: string | null,
  precision: StakeholderDatePrecision = null,
): string {
  if (!value) return "";
  return stakeholderDateMode(value, precision) === "year"
    ? stakeholderYearInput(value) : value.slice(0, 10);
}

/** Show day/month only when precision is known (or legacy non-Jan-1). */
export function stakeholderExactDate(
  value: string | null,
  precision: StakeholderDatePrecision = null,
): string | null {
  if (!value || stakeholderDateMode(value, precision) !== "day") return null;
  const date = value.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const parsed = new Date(date + "T00:00:00.000Z");
  if (Number.isNaN(parsed.getTime())) return null;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
  }).format(parsed);
}

/** Legacy Jan-1 values cannot be automatically distinguished from year-only. */
export function stakeholderDatePrecisionUnknown(
  value: string | null,
  precision: StakeholderDatePrecision = null,
): boolean {
  return !!value && precision === null && value.slice(5, 10) === "-01-01";
}
