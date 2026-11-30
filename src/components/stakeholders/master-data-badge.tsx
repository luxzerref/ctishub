import { resolveBadgeTone, type MasterBadgeTone } from "@/modules/reference/master-data-style";

export function MasterDataBadge({ label, tone, fallback = "neutral" }: {
  label: string; tone?: string | null; fallback?: MasterBadgeTone;
}) {
  return <span className={`sector-badge sector-badge-${resolveBadgeTone(tone, fallback)}`}>{label}</span>;
}
