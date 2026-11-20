/** Stable technical identifiers stay in storage/API; names use separate UI lines. */
export function getStakeholderDisplayParts(alias: string, legalName: string | null | undefined) {
  const shortName = alias.trim();
  const officialName = legalName?.trim();
  return {
    alias: shortName,
    officialName: officialName && officialName.toLocaleLowerCase("id-ID") !== shortName.toLocaleLowerCase("id-ID")
      ? officialName
      : null,
  };
}

/** Monogram fallback until logo upload/storage is introduced separately. */
export function getStakeholderMonogram(alias: string): string {
  const words = alias.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "CT";
  return words.length > 1
    ? words.slice(0, 2).map((word) => word.slice(0, 1)).join("").toLocaleUpperCase("id-ID")
    : (words[0] ?? "CT").slice(0, 2).toLocaleUpperCase("id-ID");
}

export function resolveStakeholderTypeLabel(
  code: string | null | undefined,
  options: readonly { code: string; label: string }[],
  loading: boolean,
  error: boolean,
): string {
  if (!code) return "Belum ditetapkan";
  const option = options.find((item) => item.code === code);
  if (option) return option.label;
  if (loading) return "Memuat jenis organisasi…";
  return error ? "Jenis organisasi tidak dapat dimuat" : "Nama jenis organisasi belum tersedia di Master Data";
}
