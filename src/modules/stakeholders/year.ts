/**
 * Stakeholder submission and implementation are year-granularity business data.
 * The existing PostgreSQL DATE columns are retained for compatibility; new
 * year-only values are encoded as 1 January internally, never displayed as a
 * real day/month. Legacy full dates remain untouched when years are unchanged.
 */
export function isStakeholderYear(value: unknown): value is string {
  return typeof value === "string" && /^[1-9][0-9]{3}$/.test(value);
}

export function stakeholderYearInput(value: string | null): string {
  return value && /^\d{4}/.test(value) ? value.slice(0, 4) : "";
}

export function stakeholderYearDisplay(value: string | null): string {
  return stakeholderYearInput(value) || "—";
}
