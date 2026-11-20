/** Friendly UI labels; stable codes remain in storage/API. */
export function formatStakeholderDisplayName(alias: string, legalName: string | null | undefined): string {
  const shortName = alias.trim();
  const officialName = legalName?.trim();
  if (!officialName || officialName.toLocaleLowerCase("id-ID") === shortName.toLocaleLowerCase("id-ID")) {
    return shortName;
  }
  return `${shortName} (${officialName})`;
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
