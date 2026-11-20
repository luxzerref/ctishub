import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { readCreatedStakeholderId } from "@/modules/stakeholders/creation-notice";

describe("Stakeholder create success profile link", () => {
  it("uses only valid server-generated IDs", () => {
    expect(readCreatedStakeholderId({ data: { id: "cmq9stakeholder_001" } })).toBe("cmq9stakeholder_001");
    expect(readCreatedStakeholderId({ data: { id: "A-B_12" } })).toBe("A-B_12");
  });

  it.each([
    null,
    {},
    { id: "cmq9wronglocation" },
    { data: {} },
    { data: { id: 123 } },
    { data: { id: "" } },
    { data: { id: "../admin" } },
    { data: { id: "bad/id" } },
    { data: { id: "x".repeat(65) } },
  ])("does not create a profile link from malformed data: %j", (input) => {
    expect(readCreatedStakeholderId(input)).toBeNull();
  });

  it("wires creation feedback to the real POST response and keeps refreshing the list", () => {
    const form = readFileSync(resolve("src/components/stakeholders/stakeholder-create-form.tsx"), "utf8");
    const list = readFileSync(resolve("src/components/stakeholders/stakeholder-list.tsx"), "utf8");

    expect(form).toContain('fetch("/api/v1/stakeholders"');
    expect(form).toContain("id: readCreatedStakeholderId(responseBody)");
    expect(form).toContain("onCreated({");
    expect(list).toContain("setCreatedStakeholder(created)");
    expect(list).toContain("setRetry((current) => current + 1)");
    expect(list).toContain('role="status"');
    expect(list).toContain("Stakeholder berhasil dibuat");
    expect(list).toContain("encodeURIComponent(createdStakeholder.id)");
    expect(list).toContain("Lihat Profil");
    expect(list).toContain("setCreatedStakeholder(null)");
  });
});
