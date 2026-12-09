import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ $transaction: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/modules/auth/authorization", () => ({
  assertUserPermission: vi.fn(),
  UserPermissionDeniedError: class UserPermissionDeniedError extends Error {},
}));

import { assertUserPermission, UserPermissionDeniedError } from "@/modules/auth/authorization";
import { createStakeholderNda, parseNdaInput, updateStakeholderNda } from "@/modules/stakeholders/domain-mutations";
import { ndaValidityWhere, parseStakeholderListQuery } from "@/modules/stakeholders/read";

const tx = {
  stakeholder: { findFirst: vi.fn() },
  documentStakeholder: { findFirst: vi.fn() },
  stakeholderNda: { create: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
  auditLog: { create: vi.fn() },
  stakeholderActivity: { create: vi.fn() },
};
const existing = {
  id: "nda-1", ndaNumber: "LEGACY", bssnNumber: null, stakeholderNumber: null,
  documentId: null, effectiveAt: null, expiresAt: null, validityType: "unknown",
};
const payload = {
  bssn_number: "BSSN-001", stakeholder_number: "SH-001",
  bssn_signer_name: "Pejabat A", bssn_signer_title: "Jabatan A",
  stakeholder_signer_name: "Pejabat B", stakeholder_signer_title: "Jabatan B",
  effective_at: "2026-12-01", expires_at: "2027-12-01", validity_type: "fixed",
  document_id: "doc-1",
};

describe("Canonical agreement metadata", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("CTIS_DOCUMENT_REGISTRY_ENABLED", "true");
    db.$transaction.mockImplementation(async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx));
    tx.stakeholder.findFirst.mockResolvedValue({ id: "sh-1" });
    tx.documentStakeholder.findFirst.mockResolvedValue({ documentId: "doc-1" });
    tx.stakeholderNda.create.mockResolvedValue({ id: "nda-1" });
    tx.stakeholderNda.findFirst.mockResolvedValue(existing);
  });
  afterEach(() => vi.unstubAllEnvs());

  it("stores two party numbers and signatories with one stable document reference", async () => {
    expect(await createStakeholderNda("sh-1", parseNdaInput(payload), "admin-1")).toBe("nda-1");
    expect(tx.documentStakeholder.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { documentId: "doc-1", stakeholderId: "sh-1", document: { folderKey: "nda-pks", archivedAt: null, archivePendingAt: null } },
    }));
    expect(tx.stakeholderNda.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      ndaNumber: "BSSN-001", bssnNumber: "BSSN-001", stakeholderNumber: "SH-001",
      bssnSignerName: "Pejabat A", stakeholderSignerTitle: "Jabatan B",
      documentId: "doc-1", validityType: "fixed",
    }) }));
    expect(tx.auditLog.create).toHaveBeenCalledTimes(1);
  });
  it("records a final or draft designation only on a linked document", async () => {
    const draft = parseNdaInput({ ...payload, agreement_stage: "draft" });
    expect(draft.agreementStage).toBe("draft");
    await createStakeholderNda("sh-1", draft, "admin-1");
    expect(tx.stakeholderNda.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ agreementStage: "draft", documentId: "doc-1" }) }));
    await expect(createStakeholderNda("sh-1", parseNdaInput({ bssn_number: "B2", agreement_stage: "final" }), "admin-1")).rejects.toMatchObject({ code: "NDA_DOCUMENT_NOT_LINKED" });
    expect(() => parseNdaInput({ ...payload, agreement_stage: "invalid" })).toThrow();
    expect(() => parseNdaInput({ ...payload, selection_status: "primary" })).toThrow();
  });
  it("protects the selected agreement from changing file or becoming a draft", async () => {
    tx.stakeholderNda.findFirst.mockResolvedValue({ ...existing, documentId: "doc-1", agreementStage: "final", selectionStatus: "primary" });
    await expect(updateStakeholderNda("sh-1", "nda-1", parseNdaInput({ agreement_stage: "draft" }, true), "admin-1")).rejects.toMatchObject({ code: "NDA_PRIMARY_PROTECTED" });
    await expect(updateStakeholderNda("sh-1", "nda-1", parseNdaInput({ document_id: null }, true), "admin-1")).rejects.toMatchObject({ code: "NDA_PRIMARY_PROTECTED" });
    expect(tx.stakeholderNda.update).not.toHaveBeenCalled();
  });
  it("does not automatically assign a legacy NDA number to either party", async () => {
    await updateStakeholderNda("sh-1", "nda-1", parseNdaInput({ bssn_number: "NEW-BSSN", stakeholder_number: "NEW-SH" }, true), "admin-1");
    expect(tx.stakeholderNda.update).toHaveBeenCalledWith({ where: { id: "nda-1" }, data: { bssnNumber: "NEW-BSSN", stakeholderNumber: "NEW-SH" } });
    expect(tx.documentStakeholder.findFirst).not.toHaveBeenCalled();
  });
  it("refuses a document that is not linked to the same stakeholder and category", async () => {
    tx.documentStakeholder.findFirst.mockResolvedValue(null);
    await expect(createStakeholderNda("sh-1", parseNdaInput(payload), "admin-1")).rejects.toMatchObject({ code: "NDA_DOCUMENT_NOT_LINKED" });
    expect(tx.stakeholderNda.create).not.toHaveBeenCalled();
  });
  it("requires live document permissions for new association and explicit unlink", async () => {
    vi.mocked(assertUserPermission).mockRejectedValueOnce(new UserPermissionDeniedError());
    await expect(createStakeholderNda("sh-1", parseNdaInput(payload), "admin-1")).rejects.toMatchObject({ status: 403 });
    tx.stakeholderNda.findFirst.mockResolvedValueOnce({ ...existing, documentId: "doc-1" });
    vi.mocked(assertUserPermission).mockRejectedValueOnce(new UserPermissionDeniedError());
    await expect(updateStakeholderNda("sh-1", "nda-1", parseNdaInput({ document_id: null }, true), "admin-1")).rejects.toMatchObject({ status: 403 });
    expect(tx.stakeholderNda.update).not.toHaveBeenCalled();
  });
  it("validates fixed dates and explicit indefinite validity without guessing", () => {
    expect(parseNdaInput({ bssn_number: "B1", validity_type: "indefinite", expires_at: null })).toMatchObject({ validityType: "indefinite", expiresAt: null });
    expect(() => parseNdaInput({ bssn_number: "B1", validity_type: "fixed" })).toThrowError(expect.objectContaining({ code: "INVALID_NDA_VALIDITY" }));
    expect(() => parseNdaInput({ ...payload, validity_type: "indefinite" })).toThrowError(expect.objectContaining({ code: "INVALID_NDA_VALIDITY" }));
    expect(() => parseNdaInput({ ...payload, bssn_number: null, stakeholder_number: null })).toThrow();
  });
  it("validates partial updates against stored dates and retains legacy expiry input support", async () => {
    tx.stakeholderNda.findFirst.mockResolvedValueOnce({ ...existing, effectiveAt: new Date("2026-12-01T00:00:00Z") });
    await expect(updateStakeholderNda("sh-1", "nda-1", parseNdaInput({ expires_at: "2026-11-30" }, true), "admin-1")).rejects.toMatchObject({ code: "INVALID_DATE_ORDER" });
    await updateStakeholderNda("sh-1", "nda-1", parseNdaInput({ expires_at: "2027-12-01" }, true), "admin-1");
    expect(tx.stakeholderNda.update).toHaveBeenCalledWith(expect.objectContaining({ data: { expiresAt: new Date("2027-12-01T00:00:00Z"), validityType: "fixed" } }));
  });
  it("keeps date status filters independent of the legacy stakeholder status filter", () => {
    const today = new Date("2026-12-09T00:00:00Z");
    expect(parseStakeholderListQuery(new URLSearchParams("nda_validity=expiring")).ndaValidity).toBe("expiring");
    expect(ndaValidityWhere("expiring", today)).toMatchObject({ AND: [expect.any(Object), { expiresAt: { gt: today, lte: new Date("2027-01-08T00:00:00Z") } }] });
    expect(ndaValidityWhere("indefinite", today)).toMatchObject({ AND: [expect.any(Object), { expiresAt: null, validityType: "indefinite" }] });
  });
  it("adds nullable identity fields and a guarded foreign key without destructive DDL", () => {
    const sql = readFileSync("prisma/migrations/20261209080000_nda_agreement_metadata/migration.sql", "utf8");
    expect(sql).toContain('ADD COLUMN "validityType" TEXT NOT NULL DEFAULT \'unknown\'');
    expect(sql).toContain('WHERE "expiresAt" IS NOT NULL');
    expect(sql).toContain('REFERENCES "document_stakeholders"("documentId", "stakeholderId")');
    expect(sql).toContain("ON DELETE RESTRICT");
    expect(sql).not.toMatch(/\b(?:DROP|TRUNCATE|DELETE FROM)\b/i);
    expect(readFileSync("src/modules/documents/registry.ts", "utf8")).toContain("stakeholderId: { notIn: input.stakeholderIds }");
  });
});
