/** Shared pure helpers for live Master Data and legacy-compatible aliases. */
export type ManagedClassificationChoice = {
  code: string;
  label: string;
  isActive?: boolean;
  supervisorOption?: { code: string } | null;
};
export type ClassificationCatalog = {
  supervisors: readonly ManagedClassificationChoice[];
  labels: readonly ManagedClassificationChoice[];
};
export function managedAlias(value: string): boolean {
  return /^ID_[A-F0-9]{32}$/.test(value);
}
export function classificationPairError(
  catalog: ClassificationCatalog,
  supervisor: string | null | undefined,
  label: string | null | undefined,
  oldSupervisor?: string | null,
  oldLabel?: string | null,
): "pembina_sektor" | "labeling_ctis" | "pair" | null {
  const parent = catalog.supervisors.find(row => row.code === supervisor);
  const child = catalog.labels.find(row => row.code === label);
  if (supervisor && (!parent || (parent.isActive === false && supervisor !== oldSupervisor))) return "pembina_sektor";
  if (label && (!child || (child.isActive === false && label !== oldLabel))) return "labeling_ctis";
  if (supervisor && label && child?.supervisorOption?.code !== supervisor) return "pair";
  return null;
}
export function classificationName(value: string | null | undefined, choices: readonly ManagedClassificationChoice[]): string {
  if (!value) return "Belum ditetapkan";
  return choices.find(row => row.code === value)?.label ?? value;
}
/** Accept a legacy alias, an ID used as an alias, or an unambiguous name. */
export function resolveClassificationAlias(value: string, choices: readonly ManagedClassificationChoice[]): string | null {
  if (!value) return "";
  const active = choices.filter(row => row.isActive !== false);
  const direct = active.find(row => row.code === value);
  if (direct) return direct.code;
  const matches = active.filter(row => row.label.toLocaleLowerCase("id-ID") === value.toLocaleLowerCase("id-ID"));
  return matches.length === 1 ? matches[0].code : null;
}
