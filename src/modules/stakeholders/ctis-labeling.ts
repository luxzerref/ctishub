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

/**
 * Pembina Sektor is optional even when Labeling CTIS is already known.
 * When Pembina is explicitly assigned, the chosen label must belong to it.
 * Internasional and Lainnya have no assigned Pembina.
 */
export function ctisLabelAllowedForSupervisor(
  label: string | null | undefined,
  supervisor: string | null | undefined,
): boolean {
  if (!label) return true;
  const entry = ctisLabelOptions.find(option => option.code === label);
  if (!entry) return false;
  if (!supervisor) return true;
  return entry.supervisor === supervisor;
}

export function ctisLabelsForSupervisor(supervisor: string | null | undefined) {
  return supervisor
    ? ctisLabelOptions.filter(option => option.supervisor === supervisor)
    : ctisLabelOptions;
}

export function ctisLabelName(value: string | null | undefined): string {
  if (!value) return "Belum ditetapkan";
  return ctisLabelOptions.find(option => option.code === value)?.name ?? value;
}
