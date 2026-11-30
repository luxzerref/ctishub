import { reject } from "@/modules/admin/common";
import { isMasterBadgeTone, type MasterBadgeTone } from "@/modules/reference/master-data-style";
export type MasterDataStyleWrite = { import_alias?: string | null; badge_tone?: MasterBadgeTone | null };
export function parseMasterDataStyle(input: Record<string, unknown>): MasterDataStyleWrite {
  const result: MasterDataStyleWrite = {};
  if ("import_alias" in input) {
    if (input.import_alias === null || input.import_alias === "") result.import_alias = null;
    else {
      if (typeof input.import_alias !== "string") reject("INVALID_IMPORT_ALIAS");
      const value = input.import_alias.trim().toUpperCase();
      if (!/^[A-Z][A-Z0-9_]{1,63}$/.test(value)) reject("INVALID_IMPORT_ALIAS");
      result.import_alias = value;
    }
  }
  if ("badge_tone" in input) {
    if (input.badge_tone === null || input.badge_tone === "") result.badge_tone = null;
    else {
      if (!isMasterBadgeTone(input.badge_tone)) reject("INVALID_BADGE_TONE");
      result.badge_tone = input.badge_tone;
    }
  }
  return result;
}
export function masterDataStyleData(input: MasterDataStyleWrite) {
  return {
    ...(input.import_alias !== undefined ? { importAlias: input.import_alias } : {}),
    ...(input.badge_tone !== undefined ? { badgeTone: input.badge_tone } : {}),
  };
}
