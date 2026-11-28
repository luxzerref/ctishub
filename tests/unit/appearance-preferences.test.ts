import { describe, expect, it } from "vitest";

import {
  ACCENT_KEY, DENSITY_KEY, THEME_KEY, accentOptions, defaultAppearance,
  densityOptions, isAccent, isDensity, isThemeMode, parseAppearance, resolveTheme,
} from "@/components/theme/appearance-preferences";

describe("JUSTCTIS appearance preference contract", () => {
  it("keeps the legacy keys and defaults for users with existing settings", () => {
    expect(THEME_KEY).toBe("justctis.theme");
    expect(ACCENT_KEY).toBe("justctis.accent");
    expect(DENSITY_KEY).toBe("justctis.density");
    expect(defaultAppearance).toEqual({ mode: "light", accent: "sage", density: "normal" });
    expect(parseAppearance({ mode: "dark", accent: "mint" }))
      .toEqual({ mode: "dark", accent: "mint", density: "normal" });
  });

  it("accepts system mode and resolves it based on OS preference", () => {
    expect(isThemeMode("system")).toBe(true);
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
    expect(resolveTheme("light", true)).toBe("light");
  });

  it("provides exactly eight stable menu accent colors", () => {
    expect(accentOptions.map(({ value }) => value))
      .toEqual(["sage", "sky", "lavender", "rose", "peach", "mint", "teal", "indigo"]);
    expect(accentOptions.map(({ value }) => value).filter((value) => isAccent(value)))
      .toHaveLength(8);
    expect(isAccent("__prototype__")).toBe(false);
    expect(isAccent(null)).toBe(false);
  });

  it("provides compact, normal, and comfortable density without corrupting invalid values", () => {
    expect(densityOptions.map(({ value }) => value))
      .toEqual(["compact", "normal", "comfortable"]);
    expect(isDensity("compact")).toBe(true);
    expect(isDensity("comfortable")).toBe(true);
    expect(isDensity("arbitrary")).toBe(false);
    expect(parseAppearance({ mode: "system", accent: "indigo", density: "comfortable" }))
      .toEqual({ mode: "system", accent: "indigo", density: "comfortable" });
    expect(parseAppearance({ mode: "invalid", accent: "unknown", density: "huge" }))
      .toEqual(defaultAppearance);
  });
});
