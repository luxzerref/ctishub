import type { IconName } from "@/components/ui/icon";
import { getSectorTone, type SectorTone } from "@/components/stakeholders/sector-badge";
import type { CtisLabelCode } from "@/modules/stakeholders/ctis-labeling";

/**
 * One source of truth for category icons and pastel tones in dashboard charts.
 * Tone names reuse the approved nine-sector palette from globals.css.
 * Icons use the existing inline SVG system (no external font or CDN).
 */
export type DashboardCategoryVisual = Readonly<{ tone: SectorTone; icon: IconName }>;

export const dashboardSectorIcons: Record<SectorTone, IconName> = {
  government: "building",
  energy: "zap",
  transport: "train",
  finance: "landmark",
  health: "heart-pulse",
  ict: "monitor",
  food: "wheat",
  defense: "shield",
  neutral: "ellipsis",
};

export const dashboardCtisCategoryVisual: Record<CtisLabelCode, DashboardCategoryVisual> = {
  KL_PUSAT: { tone: "government", icon: "building" },
  PEMDA: { tone: "food", icon: "house" },
  KESEHATAN: { tone: "health", icon: "heart-pulse" },
  PENDIDIKAN: { tone: "transport", icon: "graduation-cap" },
  PERTAHANAN: { tone: "defense", icon: "shield" },
  KEUANGAN: { tone: "finance", icon: "landmark" },
  ESDM: { tone: "energy", icon: "zap" },
  TRANSPORTASI: { tone: "transport", icon: "train" },
  TIK: { tone: "ict", icon: "monitor" },
  INDUSTRI: { tone: "energy", icon: "factory" },
  UKER_BSSN: { tone: "food", icon: "layers" },
  INTERNASIONAL: { tone: "government", icon: "globe" },
  LAINNYA: { tone: "neutral", icon: "ellipsis" },
};

export function dashboardSectorVisual(
  code: string | null | undefined,
  name: string | null | undefined,
): DashboardCategoryVisual {
  const tone = getSectorTone(code, name);
  return { tone, icon: dashboardSectorIcons[tone] };
}

export function dashboardCtisVisual(code: string | null | undefined): DashboardCategoryVisual {
  if (!code || !Object.prototype.hasOwnProperty.call(dashboardCtisCategoryVisual, code)) {
    return { tone: "neutral", icon: "ellipsis" };
  }
  return dashboardCtisCategoryVisual[code as CtisLabelCode];
}

const yearTones: readonly SectorTone[] = [
  "government", "finance", "transport", "energy", "health",
  "ict", "food", "defense", "neutral",
];
/** Same year is the same color, even when the applied filters change. */
export function dashboardYearTone(year: number): SectorTone {
  return yearTones[((year % yearTones.length) + yearTones.length) % yearTones.length];
}
