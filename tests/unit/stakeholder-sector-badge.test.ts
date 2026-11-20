import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SectorBadge, getSectorTone } from "@/components/stakeholders/sector-badge";

describe("Stakeholder sector badges", () => {
  it("maps stable sector codes and name fallbacks", () => {
    const expected: Record<string, string> = {
      SKT001:"government", SKT002:"energy", SKT003:"transport",
      SKT004:"finance", SKT005:"health", SKT006:"ict",
      SKT007:"food", SKT008:"defense", SKT009:"neutral",
    };
    for (const [code, tone] of Object.entries(expected)) {
      expect(getSectorTone(code, "")).toBe(tone);
    }
    expect(getSectorTone("updated", "KEUANGAN")).toBe("finance");
    expect(getSectorTone("updated", "SEKTOR BARU")).toBe("neutral");
  });

  it("retains readable sector text independent of color", () => {
    const html = renderToStaticMarkup(createElement(SectorBadge, {
      sector: { code: "SKT005", name: "KESEHATAN" },
    }));
    expect(html).toContain("KESEHATAN");
    expect(html).toContain("sector-badge-health");
    expect(renderToStaticMarkup(createElement(SectorBadge, { sector: null })))
      .toContain("Belum ditetapkan");
  });
});
