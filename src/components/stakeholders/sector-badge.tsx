import { resolveBadgeTone, type MasterBadgeTone } from "@/modules/reference/master-data-style";

type Sector = { code: string; name: string; badgeTone?: string | null };

export type SectorTone = MasterBadgeTone;

const sectorCodes: Record<string, SectorTone> = {
  SKT001: "government",
  SKT002: "energy",
  SKT003: "transport",
  SKT004: "finance",
  SKT005: "health",
  SKT006: "ict",
  SKT007: "food",
  SKT008: "defense",
  SKT009: "neutral",
};

const names: Record<string, SectorTone> = {
  "ADM PEMERINTAH": "government",
  "ESDM": "energy",
  "TRANSPORTASI": "transport",
  "KEUANGAN": "finance",
  "KESEHATAN": "health",
  "TIK": "ict",
  "PANGAN": "food",
  "PERTAHANAN": "defense",
  "LAINNYA": "neutral",
};

export function getSectorTone(code: string | null | undefined, name: string | null | undefined, override?: string | null): SectorTone {
  const normalizedCode = code?.trim().toLocaleUpperCase("id-ID") ?? "";
  const normalizedName = name?.trim().toLocaleUpperCase("id-ID") ?? "";
  return resolveBadgeTone(override, sectorCodes[normalizedCode] ?? names[normalizedName] ?? "neutral");
}

export function SectorBadge({ sector }: { sector: Sector | null | undefined }) {
  const label = sector?.name?.trim() || "Belum ditetapkan";
  const tone = getSectorTone(sector?.code, sector?.name, sector?.badgeTone);
  return <span className={`sector-badge sector-badge-${tone}`}>{label}</span>;
}
