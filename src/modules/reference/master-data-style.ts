/** Fixed pastel palette, reused by light/dark CSS. No arbitrary CSS input. */
export const masterBadgeTones = [
  { value: "government", label: "Biru" },
  { value: "energy", label: "Amber" },
  { value: "transport", label: "Lavender" },
  { value: "finance", label: "Hijau" },
  { value: "health", label: "Rose" },
  { value: "ict", label: "Cyan" },
  { value: "food", label: "Sage" },
  { value: "defense", label: "Merah" },
  { value: "neutral", label: "Abu-abu" },
] as const;
export type MasterBadgeTone = (typeof masterBadgeTones)[number]["value"];
export function isMasterBadgeTone(value: unknown): value is MasterBadgeTone {
  return typeof value === "string" && masterBadgeTones.some(tone => tone.value === value);
}
export function resolveBadgeTone(value: unknown, fallback: MasterBadgeTone = "neutral"): MasterBadgeTone {
  return isMasterBadgeTone(value) ? value : fallback;
}
