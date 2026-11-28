import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { LogoutButton } from "@/components/auth/logout-button";
import { ThemeControls, ThemeSettingsPanel } from "@/components/theme/theme-controls";

describe("JUSTCTIS theme controls", () => {
  it("hides settings under one accessible gear button by default", () => {
    const markup = renderToStaticMarkup(createElement(ThemeControls));

    expect(markup).toContain('aria-label="Pengaturan tampilan"');
    expect(markup).toContain('aria-expanded="false"');
    expect(markup).toContain('title="Pengaturan tampilan"');
    expect(markup).not.toContain("Pilih warna aksen menu");
  });

  it("shows light/dark controls and all pastel menu accents inside the panel", () => {
    const markup = renderToStaticMarkup(
      createElement(ThemeSettingsPanel, {
        accent: "sage",
        id: "settings-test",
        mode: "dark",
        onAccentChange: vi.fn(),
        onModeChange: vi.fn(),
      }),
    );

    expect(markup).toContain('id="settings-test"');
    expect(markup).toContain('aria-label="Mode tampilan"');
    expect(markup).toContain('aria-pressed="true"');
    expect(markup).toContain('aria-pressed="false"');
    expect(markup).toContain('aria-label="Pilih warna aksen menu"');
    for (const label of ["Sage", "Biru pastel", "Lavender", "Rose", "Peach", "Mint"]) {
      expect(markup).toContain(label);
    }
    expect(markup).toContain('aria-label="Pratinjau tema dan warna aksen"');
    expect(markup).toContain("Mode Gelap");
    expect(markup).toContain("Warna Simpan, Edit, dan Hapus tetap sesuai fungsinya.");
  });

  it("keeps logout as an accessible icon-only button", () => {
    const markup = renderToStaticMarkup(createElement(LogoutButton));

    expect(markup).toContain('aria-label="Keluar dari JUSTCTIS HUB"');
    expect(markup).toContain('title="Keluar"');
    expect(markup).toContain("logout-icon-button");
    expect(markup).not.toContain("Sesi CTIS");
  });
});
