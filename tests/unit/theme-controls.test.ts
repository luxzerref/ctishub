import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ThemeControls } from "@/components/theme/theme-controls";

describe("JUSTCTIS theme controls", () => {
  it("renders keyboard-accessible light and dark buttons", () => {
    const markup = renderToStaticMarkup(createElement(ThemeControls));

    expect(markup).toContain('aria-label="Mode tampilan"');
    expect(markup).toContain('aria-pressed="true"');
    expect(markup).toContain('aria-pressed="false"');
    expect(markup).toContain(" Light</button>");
    expect(markup).toContain(" Dark</button>");
  });

  it("offers six pastel menu accents independently of chart colors", () => {
    const markup = renderToStaticMarkup(createElement(ThemeControls));

    expect(markup).toContain('aria-label="Pilih warna aksen menu"');
    for (const name of ["Sage", "Biru pastel", "Lavender", "Rose", "Peach", "Mint"]) {
      expect(markup).toContain(name);
    }
  });
});
