/** Resolve a stable ID, legacy alias or unique human label without guessing.
 * A collision between a label and another option's alias is rejected.
 * Retired options are never selected by a new import. */
export type ReferenceLookupChoice = { id?: string; code: string; label?: string; isActive?: boolean; importAlias?: string | null; importAliases?: readonly { alias: string }[] };
export function resolveReferenceAlias(value: string, choices: readonly ReferenceLookupChoice[]): string | null {
  const key = value.trim();
  if (!key) return "";
  const normalized = key.toLocaleLowerCase("id-ID");
  const matches = choices.filter(row => row.isActive !== false &&
    (row.id === key || row.code.toLocaleLowerCase("id-ID") === normalized ||
      row.label?.toLocaleLowerCase("id-ID") === normalized ||
      row.importAlias?.toLocaleLowerCase("id-ID") === normalized ||
      row.importAliases?.some(item => item.alias.toLocaleLowerCase("id-ID") === normalized)));
  return matches.length === 1 ? matches[0].code : null;
}
