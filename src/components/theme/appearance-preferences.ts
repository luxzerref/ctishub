/**
 * Browser-persisted appearance preferences for JUSTCTIS HUB.
 * Keep keys stable: they are also read by the no-flash script in app/layout.
 * No account or database information is stored here.
 */
export type ThemeMode = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";
export type AccentName =
  | "sage" | "sky" | "lavender" | "rose"
  | "peach" | "mint" | "teal" | "indigo";
export type AppearanceDensity = "compact" | "normal" | "comfortable";

export type AppearancePreferences = Readonly<{
  mode: ThemeMode;
  accent: AccentName;
  density: AppearanceDensity;
}>;

export const THEME_KEY = "justctis.theme";
export const ACCENT_KEY = "justctis.accent";
export const DENSITY_KEY = "justctis.density";

export const defaultAppearance: AppearancePreferences = {
  mode: "light",
  accent: "sage",
  density: "normal",
};

export const accentOptions: ReadonlyArray<{ value: AccentName; label: string }> = [
  { value: "sage", label: "Sage" },
  { value: "sky", label: "Biru pastel" },
  { value: "lavender", label: "Lavender" },
  { value: "rose", label: "Rose" },
  { value: "peach", label: "Peach" },
  { value: "mint", label: "Mint" },
  { value: "teal", label: "Teal" },
  { value: "indigo", label: "Indigo" },
];

export const densityOptions: ReadonlyArray<{
  value: AppearanceDensity; label: string; description: string;
}> = [
  { value: "compact", label: "Ringkas", description: "Lebih banyak baris terlihat." },
  { value: "normal", label: "Normal", description: "Seimbang untuk penggunaan harian." },
  { value: "comfortable", label: "Lapang", description: "Ruang antar elemen lebih luas." },
];

export function isThemeMode(value: unknown): value is ThemeMode {
  return value === "light" || value === "dark" || value === "system";
}
export function isAccent(value: unknown): value is AccentName {
  return typeof value === "string" && accentOptions.some((item) => item.value === value);
}
export function isDensity(value: unknown): value is AppearanceDensity {
  return value === "compact" || value === "normal" || value === "comfortable";
}

export function resolveTheme(mode: ThemeMode, prefersDark: boolean): ResolvedTheme {
  return mode === "system" ? (prefersDark ? "dark" : "light") : mode;
}

/** Fallbacks preserve existing light/sage behavior for users without settings. */
export function parseAppearance(values: {
  mode?: unknown; accent?: unknown; density?: unknown;
}): AppearancePreferences {
  return {
    mode: isThemeMode(values.mode) ? values.mode : defaultAppearance.mode,
    accent: isAccent(values.accent) ? values.accent : defaultAppearance.accent,
    density: isDensity(values.density) ? values.density : defaultAppearance.density,
  };
}
