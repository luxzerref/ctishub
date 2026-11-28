import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
import { newInternalIdentity } from "@/lib/internal-identity";
import { parseStakeholderMutation } from "@/modules/stakeholders/mutations";
import { parseVmAssetMutation } from "@/modules/infrastructure/vm-assets/contract";
import { parseReferenceCreate } from "@/modules/admin/reference-options";
import { createStakeholderImportTemplate } from "@/modules/stakeholders/import";

describe("V3 compatible identity simplification", () => {
  it("generates one opaque identity within legacy validators", () => {
    const ids = Array.from({ length: 1000 }, newInternalIdentity);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every(id => /^ID_[A-F0-9]{32}$/.test(id))).toBe(true);
  });
  it("accepts code-free creation and keeps explicit legacy inputs", () => {
    expect(parseStakeholderMutation({ name: "Example", status: "active" }).code).toBeUndefined();
    expect(parseStakeholderMutation({ code: "OLD001", name: "Example", status: "active" }).code).toBe("OLD001");
    expect(parseVmAssetMutation({ name: "Example VM" }).assetCode).toBeUndefined();
    expect(parseReferenceCreate({ category: "ownership_type", label: "Example" }).code).toBeUndefined();
    expect(parseReferenceCreate({ category: "ownership_type", code: "OWN010", label: "Example" }).code).toBe("OWN010");
  });
  it("does not require users to edit identity fields", () => {
    for (const path of [
      "src/components/stakeholders/stakeholder-create-form.tsx",
      "src/components/stakeholders/stakeholder-edit-form.tsx",
      "src/components/admin/reference-management.tsx",
    ]) expect(readFileSync(path, "utf8")).not.toContain('name="code"');
    expect(readFileSync("src/components/admin/reference-management.tsx", "utf8")).not.toContain("required value={code}");
    expect(readFileSync("src/components/infrastructure/vm-asset-form.tsx", "utf8")).not.toContain('name="asset_code"');
  });
  it("omits stakeholder code from new import templates", async () => {
    const header = (await createStakeholderImportTemplate("csv")).toString("utf8").trim().split(",");
    expect(header).not.toContain("code");
    expect(header).not.toContain("parent_stakeholder_code");
    expect(header).toContain("parent_stakeholder_id");
  });
});
