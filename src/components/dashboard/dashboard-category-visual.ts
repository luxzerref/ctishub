import type { IconName } from "@/components/ui/icon";
import { getSectorTone, type SectorTone } from "@/components/stakeholders/sector-badge";
import { resolveBadgeTone } from "@/modules/reference/master-data-style";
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
  override?: string | null,
): DashboardCategoryVisual {
  const defaultTone = getSectorTone(code, name);
  return { tone: resolveBadgeTone(override, defaultTone), icon: dashboardSectorIcons[defaultTone] };
}

export function dashboardCtisVisual(code: string | null | undefined, override?: string | null): DashboardCategoryVisual {
  const defaults: DashboardCategoryVisual = code && Object.prototype.hasOwnProperty.call(dashboardCtisCategoryVisual, code)
    ? dashboardCtisCategoryVisual[code as CtisLabelCode] : { tone: "neutral", icon: "ellipsis" };
  return { ...defaults, tone: resolveBadgeTone(override, defaults.tone) };
}

const yearTones: readonly SectorTone[] = [
  "government", "finance", "transport", "energy", "health",
  "ict", "food", "defense", "neutral",
];
/** Same year is the same color, even when the applied filters change. */
export function dashboardYearTone(year: number): SectorTone {
  return yearTones[((year % yearTones.length) + yearTones.length) % yearTones.length];
}

/** Operational dashboard follows the same palette as implementation progress. */
export function dashboardVmStatusVisual(status: string): DashboardCategoryVisual {
  switch (status.toLowerCase()) {
    case "active":
    case "running": return { tone: "finance", icon: "check-circle" };
    case "maintenance": return { tone: "energy", icon: "settings" };
    case "stopped": return { tone: "health", icon: "ban" };
    default: return { tone: "neutral", icon: "monitor" };
  }
}

export function dashboardVmEnvironmentVisual(label?: string | null, override?: string | null): DashboardCategoryVisual {
  const name = label?.toLowerCase() ?? "";
  const fallback = name.includes("production") || name.includes("produksi") ? "finance"
    : name.includes("sandbox") ? "transport"
    : name.includes("lab") ? "government"
    : name.includes("dev") ? "ict"
    : name.includes("stag") || name.includes("test") ? "energy" : "neutral";
  return { tone: resolveBadgeTone(override, fallback), icon: "layers" };
}
