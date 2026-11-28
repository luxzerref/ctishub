import { describe, expect, it } from "vitest";

import {
  dashboardCtisCategoryVisual,
  dashboardCtisVisual,
  dashboardSectorIcons,
  dashboardSectorVisual,
  dashboardYearTone,
} from "@/components/dashboard/dashboard-category-visual";
import { ctisLabelOptions } from "@/modules/stakeholders/ctis-labeling";

describe("JUSTCTIS dashboard pastel theme tokens", () => {
  it("gives every CTIS label its own explicit icon/tone instead of random colors", () => {
    expect(Object.keys(dashboardCtisCategoryVisual).sort())
      .toEqual(ctisLabelOptions.map((row) => row.code).sort());
    for (const option of ctisLabelOptions) {
      const visual = dashboardCtisVisual(option.code);
      expect(visual.tone).not.toBe("");
      expect(visual.icon).not.toBe("");
      expect(Object.keys(dashboardSectorIcons)).toContain(visual.tone);
    }
    expect(dashboardCtisVisual("PENDIDIKAN").icon).toBe("graduation-cap");
    expect(dashboardCtisVisual("INDUSTRI").icon).toBe("factory");
    expect(dashboardCtisVisual("INTERNASIONAL").icon).toBe("globe");
    expect(dashboardCtisVisual(null)).toEqual({ tone: "neutral", icon: "ellipsis" });
    expect(dashboardCtisVisual("INVALID")).toEqual({ tone: "neutral", icon: "ellipsis" });
  });

  it("keeps existing nine IIV sector semantics and their existing inline icons", () => {
    expect(dashboardSectorVisual("SKT001", "Administrasi Pemerintahan"))
      .toEqual({ tone: "government", icon: "building" });
    expect(dashboardSectorVisual("SKT002", "Energi dan Sumber Daya Mineral"))
      .toEqual({ tone: "energy", icon: "zap" });
    expect(dashboardSectorVisual("SKT004", "Keuangan"))
      .toEqual({ tone: "finance", icon: "landmark" });
    expect(dashboardSectorVisual(null, null))
      .toEqual({ tone: "neutral", icon: "ellipsis" });
  });

  it("uses a deterministic pastel tone for each implementation year", () => {
    expect(dashboardYearTone(2023)).toBe(dashboardYearTone(2023));
    expect(dashboardYearTone(2024)).toBe(dashboardYearTone(2024));
    expect(dashboardYearTone(2023)).not.toBe(dashboardYearTone(2024));
    expect(Object.keys(dashboardSectorIcons)).toContain(dashboardYearTone(2024));
  });
});
