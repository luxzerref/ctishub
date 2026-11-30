import { describe, expect, it } from "vitest";
import { auditActorDisplay } from "@/modules/admin/audit-actor-display";

describe("accurate administration audit attribution", () => {
  it("shows the actual web account when one is linked", () => {
    expect(auditActorDisplay({ action: "administration.sector.deleted", source: "web", actor: { fullName: "Admin", email: "admin@example.invalid" } }))
      .toEqual({ name: "Admin", detail: "admin@example.invalid" });
  });
  it("identifies the QA permission registration terminal event", () => {
    expect(auditActorDisplay({ action: "administration.permissions.qa_catalog_registered", source: "qa_operator_cli", actor: null }))
      .toEqual({ name: "Operator terminal (QA)", detail: "Registrasi katalog izin melalui CLI" });
  });
  it("never invents an operator identity for an unattributed action", () => {
    expect(auditActorDisplay({ action: "administration.other", source: null, actor: null }).name).toBe("Aktor tidak tercatat");
  });
});
