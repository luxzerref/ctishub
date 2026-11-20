type Sector = { code: string; name: string };

export type SectorTone =
  | "government" | "energy" | "health" | "finance" | "ict"
  | "defense" | "transport" | "food" | "neutral";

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

export function getSectorTone(code: string | null | undefined, name: string | null | undefined): SectorTone {
  const normalizedCode = code?.trim().toLocaleUpperCase("id-ID") ?? "";
  const normalizedName = name?.trim().toLocaleUpperCase("id-ID") ?? "";
  return sectorCodes[normalizedCode] ?? names[normalizedName] ?? "neutral";
}

export function SectorBadge({ sector }: { sector: Sector | null | undefined }) {
  const label = sector?.name?.trim() || "Belum ditetapkan";
  const tone = getSectorTone(sector?.code, sector?.name);
  return <span className={`sector-badge sector-badge-${tone}`}>{label}</span>;
}
