/** Browser-safe descriptions of deletion dependencies. No relation is
 * automatically detached when a master option is deleted. */
export type SectorDependencies = { stakeholders: number; subsectorOptions: number };
export type SupervisorDependencies = { stakeholderSupervisors: number; supervisedLabels: number };

export function sectorDeleteBlocker(counts: SectorDependencies): string | null {
  const reasons = [
    counts.stakeholders > 0 ? counts.stakeholders + " stakeholder" : "",
    counts.subsectorOptions > 0 ? counts.subsectorOptions + " subsektor" : "",
  ].filter(Boolean);
  if (!reasons.length) return null;
  return "Sektor masih terhubung dengan " + reasons.join(" dan ") +
    ". Pindahkan relasi tersebut terlebih dahulu, atau gunakan Nonaktifkan.";
}

export function referenceDeleteBlocker(row: {
  isProtected: boolean; usageCount: number; supervisorUsage?: SupervisorDependencies;
}): string | null {
  if (row.isProtected) return "Pilihan baku CTIS dilindungi dan tidak dapat dihapus.";
  if (row.usageCount <= 0) return null;
  const counts = row.supervisorUsage;
  const reasons = counts ? [
    counts.stakeholderSupervisors > 0 ? counts.stakeholderSupervisors + " stakeholder" : "",
    counts.supervisedLabels > 0 ? counts.supervisedLabels + " Labeling CTIS" : "",
  ].filter(Boolean) : [];
  return "Pilihan masih terhubung dengan " + (reasons.length ? reasons.join(" dan ") : row.usageCount + " data") +
    ". Pindahkan relasi tersebut terlebih dahulu, atau gunakan Nonaktifkan.";
}
