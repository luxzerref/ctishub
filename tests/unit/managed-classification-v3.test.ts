import { describe, expect, it } from "vitest";
import { classificationPairError, resolveClassificationAlias } from "@/modules/stakeholders/managed-classification";
import { resolveReferenceAlias } from "@/modules/reference/resolve";

describe("V3 managed classification", () => {
  const catalog = {
    supervisors: [{ code: "ID_PARENT", label: "Pembina Baru" }, { code: "D34", label: "Pembina Lama" }],
    labels: [
      { id: "label-1", code: "ID_CHILD", label: "Label Baru", supervisorOption: { code: "ID_PARENT" } },
      { code: "RETIRED", label: "Lama", isActive: false, supervisorOption: { code: "ID_PARENT" } },
    ],
  };
  it("validates new categories and optional parents without static enum dependencies", () => {
    expect(classificationPairError(catalog, "ID_PARENT", "ID_CHILD")).toBeNull();
    expect(classificationPairError(catalog, null, "ID_CHILD")).toBeNull();
    expect(classificationPairError(catalog, "D34", "ID_CHILD")).toBe("pair");
    expect(classificationPairError(catalog, "ID_PARENT", "RETIRED")).toBe("labeling_ctis");
    expect(classificationPairError(catalog, "ID_PARENT", "RETIRED", "ID_PARENT", "RETIRED")).toBeNull();
  });
  it("resolves IDs and unique names, rejecting retired or ambiguous choices", () => {
    expect(resolveClassificationAlias("label-1", catalog.labels)).toBe("ID_CHILD");
    expect(resolveClassificationAlias("Label Baru", catalog.labels)).toBe("ID_CHILD");
    expect(resolveClassificationAlias("Lama", catalog.labels)).toBeNull();
    expect(resolveReferenceAlias("shared", [{code:"SHARED"}, {code:"OTHER",label:"Shared"}])).toBeNull();
  });
});
