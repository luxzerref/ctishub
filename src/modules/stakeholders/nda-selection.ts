import { resolveNdaValidity, type NdaValidityFilter } from "@/modules/stakeholders/nda-reminders";
export const ndaAgreementStages = ["unknown", "draft", "final"] as const;
export type NdaAgreementStage = (typeof ndaAgreementStages)[number];
export type NdaSelectionStatus = "unselected" | "primary" | "historical";
export const ndaStageLabels: Record<NdaAgreementStage, string> = {
  unknown: "Belum dikonfirmasi", draft: "Draft / non-final", final: "Final",
};
export const ndaSelectionLabels: Record<NdaSelectionStatus, string> = {
  unselected: "Belum dipilih", primary: "NDA utama", historical: "Historis",
};
export function normalizeNdaStage(value: string | null | undefined): NdaAgreementStage {
  return value === "draft" || value === "final" ? value : "unknown";
}
export function normalizeNdaSelection(value: string | null | undefined): NdaSelectionStatus {
  return value === "primary" || value === "historical" ? value : "unselected";
}
type ValidityRecord = Parameters<typeof resolveNdaValidity>[0] & { selectionStatus?: string };
export function primaryNdaValidityCounts(records: readonly ValidityRecord[], now = new Date()): Partial<Record<NdaValidityFilter, number>> {
  const primary = records.find(record => record.selectionStatus === "primary");
  if (!primary) return records.length ? { not_selected: 1 } : { missing: 1 };
  return { [resolveNdaValidity(primary, now).status]: 1 };
}
export function primaryNdaEligibility(record: Parameters<typeof resolveNdaValidity>[0] & {
  agreementStage?: string; documentId?: string | null;
}, now = new Date()): string | null {
  if (!record.documentId) return "Kaitkan perjanjian dengan file NDA/PKS di Pusat Dokumen.";
  if (record.agreementStage !== "final") return "Konfirmasi dokumen Final pada metadata Pusat Dokumen terlebih dahulu.";
  const { status } = resolveNdaValidity(record, now);
  if (status === "expired" || status === "pending") return "NDA yang sudah kedaluwarsa atau belum berlaku tidak dapat dipilih sebagai NDA utama baru.";
  return null;
}
