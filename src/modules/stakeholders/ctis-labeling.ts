/**
 * Internal JUSTCTIS label taxonomy. One label per stakeholder.
 * This is NOT the Perpres sector taxonomy or the reference subsector.
 * Intl/Lainnya are explicitly unassigned to a Directorate/Pembina.
 */
export const ctisLabelOptions = [
  { code: "KL_PUSAT", name: "K/L Pusat", supervisor: "D34" },
  { code: "PEMDA", name: "Pemerintah Daerah", supervisor: "D34" },
  { code: "KESEHATAN", name: "Kesehatan", supervisor: "D34" },
  { code: "PENDIDIKAN", name: "Pendidikan", supervisor: "D34" },
  { code: "PERTAHANAN", name: "Pertahanan", supervisor: "D34" },
  { code: "KEUANGAN", name: "Keuangan", supervisor: "D41" },
  { code: "ESDM", name: "ESDM", supervisor: "D42" },
  { code: "TRANSPORTASI", name: "Transportasi", supervisor: "D43" },
  { code: "TIK", name: "TIK", supervisor: "D43" },
  { code: "INDUSTRI", name: "Industri", supervisor: "D44" },
  { code: "UKER_BSSN", name: "Internal Uker BSSN", supervisor: "INT" },
  { code: "INTERNASIONAL", name: "Internasional", supervisor: null },
  { code: "LAINNYA", name: "Lainnya", supervisor: null },
] as const;

export type CtisLabelCode = (typeof ctisLabelOptions)[number]["code"];

export function isCtisLabelCode(value: unknown): value is CtisLabelCode {
  return typeof value === "string" &&
    ctisLabelOptions.some(option => option.code === value);
}

/** A null parent is intentional only for Internasional/Lainnya. */
export function ctisLabelAllowedForSupervisor(
  label: string | null | undefined,
  supervisor: string | null | undefined,
): boolean {
  if (!label) return true;
  const entry = ctisLabelOptions.find(option => option.code === label);
  return Boolean(entry && entry.supervisor === (supervisor || null));
}

export function ctisLabelsForSupervisor(supervisor: string | null | undefined) {
  return ctisLabelOptions.filter(option => option.supervisor === (supervisor || null));
}

export function ctisLabelName(value: string | null | undefined): string {
  if (!value) return "Belum ditetapkan";
  return ctisLabelOptions.find(option => option.code === value)?.name ?? value;
}
