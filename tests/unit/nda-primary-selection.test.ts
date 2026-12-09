import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const db = vi.hoisted(() => ({ $transaction: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/modules/auth/authorization", () => ({
  assertUserPermission: vi.fn(), requireServerPermission: vi.fn(),
  UserPermissionDeniedError: class UserPermissionDeniedError extends Error {},
}));
import { assertUserPermission, requireServerPermission, UserPermissionDeniedError } from "@/modules/auth/authorization";
import { ndaPrimaryPermissions, parsePrimaryNdaInput, selectPrimaryNda } from "@/modules/stakeholders/nda-primary-service";
import { primaryNdaEligibility, primaryNdaValidityCounts } from "@/modules/stakeholders/nda-selection";
import { parseStakeholderListQuery } from "@/modules/stakeholders/read";
import { POST } from "@/app/api/v1/stakeholders/[id]/ndas/primary/route";
const tx = {
  stakeholder: { findFirst: vi.fn() },
  stakeholderNda: { findFirst: vi.fn(), update: vi.fn() },
  auditLog: { create: vi.fn() },
  stakeholderActivity: { create: vi.fn() },
};
const final = { id: "nda-new", documentId: "doc-new", agreementStage: "final", validityType: "indefinite", effectiveAt: null, expiresAt: null };
const body = { nda_id: "nda-new", expected_primary_id: "nda-old", confirmed: true };
const actor = { id: "admin-1", email: "qa@example.invalid", fullName: "QA", permissions: new Set<string>(ndaPrimaryPermissions) };
function request(payload: unknown = body, origin = "http://localhost:3002") {
  return new Request("http://localhost:3002/api/v1/stakeholders/sh-1/ndas/primary", { method: "POST",
    headers: { Origin: origin, "Sec-Fetch-Site": "same-origin", "Content-Type": "application/json" },
    body: JSON.stringify(payload) });
}
const context = { params: Promise.resolve({ id: "sh-1" }) };
describe("Explicit primary NDA selection", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("CTIS_DOCUMENT_REGISTRY_ENABLED", "true");
    db.$transaction.mockImplementation(async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx));
    tx.stakeholder.findFirst.mockResolvedValue({ id: "sh-1" });
    tx.stakeholderNda.findFirst.mockResolvedValueOnce({ id: "nda-old" }).mockResolvedValueOnce(final);
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor });
  });
  afterEach(() => vi.unstubAllEnvs());
  it("requires explicit confirmation and a strict selection payload", () => {
    expect(parsePrimaryNdaInput(body)).toEqual({ ndaId: "nda-new", expectedPrimaryId: "nda-old" });
    for (const invalid of [{ ...body, confirmed: false }, { ...body, nda_id: "../bad" }, { ...body, isPrimary: true }, { nda_id: "nda-new", confirmed: true }]) {
      expect(() => parsePrimaryNdaInput(invalid)).toThrow();
    }
  });
  it("changes only designation and audit history, not metadata or approvals", async () => {
    expect(await selectPrimaryNda("sh-1", parsePrimaryNdaInput(body), actor.id)).toEqual({ primary_id: "nda-new", changed: true });
    expect(tx.stakeholderNda.findFirst).toHaveBeenNthCalledWith(2, expect.objectContaining({ where: {
      id: "nda-new", stakeholderId: "sh-1", documentLink: { is: { document: { folderKey: "nda-pks", archivedAt: null, archivePendingAt: null } } },
    } }));
    expect(tx.stakeholderNda.update).toHaveBeenNthCalledWith(1, { where: { id: "nda-old" }, data: { selectionStatus: "historical" } });
    expect(tx.stakeholderNda.update).toHaveBeenNthCalledWith(2, { where: { id: "nda-new" }, data: { selectionStatus: "primary" } });
    expect(tx.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ details: { previous_nda_id: "nda-old", primary_nda_id: "nda-new" } }) });
    expect(assertUserPermission).toHaveBeenCalledTimes(ndaPrimaryPermissions.length);
  });
  it("clears a designation without deleting the agreement and treats the same choice as a no-op", async () => {
    expect(await selectPrimaryNda("sh-1", { ndaId: null, expectedPrimaryId: "nda-old" }, actor.id)).toMatchObject({ primary_id: null, changed: true });
    expect(tx.stakeholderNda.update).toHaveBeenCalledExactlyOnceWith({ where: { id: "nda-old" }, data: { selectionStatus: "historical" } });
    tx.stakeholderNda.findFirst.mockReset().mockResolvedValueOnce({ id: "nda-old" });
    tx.stakeholderNda.update.mockClear();
    expect(await selectPrimaryNda("sh-1", { ndaId: "nda-old", expectedPrimaryId: "nda-old" }, actor.id)).toMatchObject({ changed: false });
    expect(tx.stakeholderNda.update).not.toHaveBeenCalled();
  });
  it("rejects a stale previous selection before any update", async () => {
    await expect(selectPrimaryNda("sh-1", { ndaId: "nda-new", expectedPrimaryId: null }, actor.id)).rejects.toMatchObject({ code: "NDA_PRIMARY_CHANGED" });
    expect(tx.stakeholderNda.update).not.toHaveBeenCalled();
  });
  it("refuses unrelated or archived documents and draft agreements", async () => {
    tx.stakeholderNda.findFirst.mockReset().mockResolvedValueOnce({ id: "nda-old" }).mockResolvedValueOnce(null);
    await expect(selectPrimaryNda("sh-1", parsePrimaryNdaInput(body), actor.id)).rejects.toMatchObject({ code: "NDA_DOCUMENT_NOT_LINKED" });
    tx.stakeholderNda.findFirst.mockReset().mockResolvedValueOnce({ id: "nda-old" }).mockResolvedValueOnce({ ...final, agreementStage: "draft" });
    await expect(selectPrimaryNda("sh-1", parsePrimaryNdaInput(body), actor.id)).rejects.toMatchObject({ code: "NDA_NOT_ELIGIBLE" });
    expect(tx.stakeholderNda.update).not.toHaveBeenCalled();
  });
  it("checks current actor grants and rejects cross-origin requests", async () => {
    vi.mocked(assertUserPermission).mockRejectedValueOnce(new UserPermissionDeniedError());
    await expect(selectPrimaryNda("sh-1", parsePrimaryNdaInput(body), actor.id)).rejects.toMatchObject({ status: 403 });
    vi.mocked(requireServerPermission).mockResolvedValueOnce({ ok: true, actor: { ...actor, permissions: new Set(["stakeholder-nda:update"]) } });
    expect((await POST(request(), context)).status).toBe(403);
    expect((await POST(request(body, "https://example.invalid"), context)).status).toBe(403);
    expect(tx.stakeholderNda.update).not.toHaveBeenCalled();
  });
  it("selects the final document through the authorized API", async () => {
    expect((await POST(request(), context)).status).toBe(200);
    expect(tx.stakeholderNda.update).toHaveBeenCalledTimes(2);
  });
  it("allows final unknown validity only as explicit selection; disallows expired or future candidates", () => {
    const now = new Date("2026-12-09T03:00:00Z");
    expect(primaryNdaEligibility(final, now)).toBeNull();
    expect(primaryNdaEligibility({ ...final, validityType: "unknown" }, now)).toBeNull();
    expect(primaryNdaEligibility({ ...final, expiresAt: "2026-12-08" }, now)).toBeTruthy();
    expect(primaryNdaEligibility({ ...final, effectiveAt: "2026-12-10" }, now)).toBeTruthy();
    expect(primaryNdaEligibility({ ...final, agreementStage: "unknown" }, now)).toBeTruthy();
  });
  it("counts only the selected agreement, retaining expired primary designations for reminders", () => {
    const now = new Date("2026-12-09T03:00:00Z");
    expect(primaryNdaValidityCounts([], now)).toEqual({ missing: 1 });
    expect(primaryNdaValidityCounts([{ selectionStatus: "historical", expiresAt: "2026-12-08" }], now)).toEqual({ not_selected: 1 });
    expect(primaryNdaValidityCounts([{ selectionStatus: "historical", expiresAt: "2026-12-08" }, { selectionStatus: "primary", expiresAt: "2027-01-08" }], now)).toEqual({ expiring: 1 });
    expect(primaryNdaValidityCounts([{ selectionStatus: "primary", expiresAt: "2026-12-08" }], now)).toEqual({ expired: 1 });
    expect(parseStakeholderListQuery(new URLSearchParams("nda_validity=not_selected")).ndaValidity).toBe("not_selected");
  });
  it("enforces one primary and valid final association with additive SQL", () => {
    const sql = readFileSync("prisma/migrations/20261209090000_nda_primary_selection/migration.sql", "utf8");
    expect(sql).toContain('DEFAULT \'unselected\'');
    expect(sql).toContain('CREATE UNIQUE INDEX "stakeholder_ndas_one_primary_per_stakeholder"');
    expect(sql).toContain('WHERE "selectionStatus" = \'primary\'');
    expect(sql).toContain('CHECK ("selectionStatus" <> \'primary\' OR ("agreementStage" = \'final\' AND "documentId" IS NOT NULL))');
    expect(sql).not.toMatch(/\b(?:DROP|TRUNCATE|DELETE FROM)\b/i);
  });
});
