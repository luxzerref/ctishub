/** Internal CTIS "Pembina Sektor" classification, independent of SKT codes. */
export const sectorSupervisorOptions = [
  { code: "D34", name: "Direktorat Keamanan Informasi Vital dan Data Strategis" },
  { code: "D41", name: "Direktorat Keamanan Siber dan Sandi Keuangan, Perdagangan, dan Pariwisata" },
  { code: "D42", name: "Direktorat Keamanan Siber dan Sandi Energi dan Sumber Daya Alam" },
  { code: "D43", name: "Direktorat Keamanan Siber dan Sandi Teknologi Informasi dan Komunikasi, Media, dan Transportasi" },
  { code: "D44", name: "Direktorat Keamanan Siber dan Sandi Industri" },
  { code: "INT", name: "Internal Uker BSSN" },
] as const;

export type SectorSupervisorCode = (typeof sectorSupervisorOptions)[number]["code"];
export const sectorSupervisorCodes = sectorSupervisorOptions.map(option => option.code);
export function isSectorSupervisorCode(value: unknown): value is SectorSupervisorCode {
  return typeof value === "string" && sectorSupervisorCodes.includes(value as SectorSupervisorCode);
}
export function sectorSupervisorLabel(value: string | null | undefined): string {
  if (!value) return "Belum ditetapkan";
  const option = sectorSupervisorOptions.find(item => item.code === value);
  // Internal Uker is a category, not a directorate. Keep its display simple.
  return option ? (option.code === "INT" ? option.name : option.code + " — " + option.name) : value;
}
