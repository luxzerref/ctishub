import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const db = vi.hoisted(() => ({ $transaction: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/modules/auth/authorization", () => ({
  assertUserPermission: vi.fn(), requireServerPermission: vi.fn(),
  UserPermissionDeniedError: class UserPermissionDeniedError extends Error {},
}));
vi.mock("@/modules/documents/nextcloud", async () => ({
  ...await vi.importActual<typeof import("@/modules/documents/nextcloud")>("@/modules/documents/nextcloud"),
  listDocumentsFromNextcloud: vi.fn(),
}));
vi.mock("@/modules/documents/nextcloud-file-actions", () => ({ readRemoteDocumentProperties: vi.fn() }));
import { assertUserPermission, requireServerPermission, UserPermissionDeniedError } from "@/modules/auth/authorization";
import { listDocumentsFromNextcloud } from "@/modules/documents/nextcloud";
import { parseUnifiedNdaInput, saveUnifiedNdaMetadata, unifiedNdaReadPermissions } from "@/modules/documents/nda-metadata";
import { POST } from "@/app/api/v1/documents/registry/nda/route";

const tx = {
  document: { findUnique: vi.fn(), findFirst: vi.fn(), create: vi.fn(), updateMany: vi.fn() },
  stakeholder: { count: vi.fn(), findFirst: vi.fn() },
  ctisActivity: { count: vi.fn() },
  documentStakeholder: { findFirst: vi.fn(), deleteMany: vi.fn(), createMany: vi.fn() },
  documentActivity: { deleteMany: vi.fn(), createMany: vi.fn() },
  stakeholderNda: { findUnique: vi.fn(), findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
  auditLog: { create: vi.fn() }, stakeholderActivity: { create: vi.fn() },
};
const stamp = "2026-12-09T01:00:00.000Z";
const document = { id: "doc-1", revision: 4, folderKey: "nda-pks", fileName: "dummy.pdf", providerFileId: "123", providerEtag: '"etag"', archivedAt: null, archivePendingAt: null };
const nda = { id: "nda-1", ndaNumber: "BSSN-1", bssnNumber: "BSSN-1", stakeholderNumber: "SH-1",
  documentId: document.id, stakeholderId: "sh-1", updatedAt: new Date(stamp), effectiveAt: null, expiresAt: null, validityType: "indefinite", agreementStage: "final", selectionStatus: "primary" };
const metadata = { bssn_number: "BSSN-1", stakeholder_number: "SH-1", validity_type: "indefinite", expires_at: null, agreement_stage: "final" };
const registry = {
  folder_key: "nda-pks", file_name: document.fileName, title: "Dummy", reference_number: null, document_date: null,
  classification: "Dummy", notes: null, stakeholder_ids: ["sh-1", "sh-2"], activity_ids: ["act-1"],
  expected_revision: 4, document_id: document.id,
};
const edit = { stakeholder_id: "sh-1", nda_id: nda.id, expected_updated_at: stamp, metadata };
const payload = { registry, write_registry: true, agreement: edit };
const actor = { id: "actor-1", email: "qa@example.invalid", fullName: "QA",
  permissions: new Set<string>([...unifiedNdaReadPermissions, "stakeholder-nda:create", "stakeholder-nda:update"]) };
let committed: boolean;
function request(body: unknown = payload, origin = "http://localhost:3002") {
  return new Request("http://localhost:3002/api/v1/documents/registry/nda", {
    method: "POST", headers: { Origin: origin, "Sec-Fetch-Site": "same-origin", "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("Unified NDA metadata", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("CTIS_DOCUMENT_REGISTRY_ENABLED", "true");
    committed = false;
    db.$transaction.mockImplementation(async (fn: (client: typeof tx) => Promise<unknown>) => {
      const result = await fn(tx);
      committed = true;
      return result;
    });
    tx.document.findUnique.mockResolvedValue(document);
    tx.document.findFirst.mockResolvedValue(null);
    tx.document.create.mockResolvedValue({ id: document.id, revision: 1 });
    tx.document.updateMany.mockResolvedValue({ count: 1 });
    tx.stakeholder.count.mockResolvedValue(2);
    tx.ctisActivity.count.mockResolvedValue(1);
    tx.stakeholder.findFirst.mockResolvedValue({ id: "sh-1" });
    tx.documentStakeholder.findFirst.mockResolvedValue({ documentId: document.id });
    tx.stakeholderNda.findUnique.mockResolvedValue({ id: nda.id });
    tx.stakeholderNda.findFirst.mockResolvedValue(nda);
    tx.stakeholderNda.create.mockResolvedValue({ id: nda.id });
    vi.mocked(listDocumentsFromNextcloud).mockResolvedValue([{ kind: "file", name: document.fileName,
      fileId: "123", etag: '"etag"', size: 1024, modifiedAt: null, mimeType: "application/pdf" }]);
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("validates category, stakeholder membership and revision tokens before writing", () => {
    expect(parseUnifiedNdaInput(payload)).toMatchObject({ writeRegistry: true, agreement: { ndaId: nda.id, stakeholderId: "sh-1", expectedUpdatedAt: stamp } });
    for (const input of [
      { ...payload, registry: { ...registry, folder_key: "sop" } },
      { ...payload, agreement: { ...edit, stakeholder_id: "unrelated" } },
      { ...payload, agreement: { ...edit, expected_updated_at: null } },
      { ...payload, agreement: { ...edit, metadata: { ...metadata, document_id: "other" } } },
      { ...payload, agreement: { ...edit, metadata: { ...metadata, selection_status: "primary" } } },
      { ...payload, agreement: { ...edit, metadata: { ...metadata, validity_type: "fixed", expires_at: null } } },
    ]) expect(() => parseUnifiedNdaInput(input)).toThrow();
    expect(db.$transaction).not.toHaveBeenCalled();
  });
  it("registers a file, adds relations and creates its NDA in a single transaction", async () => {
    tx.document.findUnique.mockResolvedValue(null);
    tx.stakeholderNda.findUnique.mockResolvedValue(null);
    const { document_id: ignored, ...newRegistry } = registry;
    expect(ignored).toBe(document.id);
    const result = await saveUnifiedNdaMetadata(parseUnifiedNdaInput({
      registry: { ...newRegistry, expected_revision: null }, write_registry: true,
      agreement: { ...edit, nda_id: null, expected_updated_at: null },
    }), actor.id);
    expect(result).toEqual({ id: document.id, revision: 1, created: true });
    expect(db.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.document.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      stakeholders: { create: [{ stakeholderId: "sh-1" }, { stakeholderId: "sh-2" }] },
    }) }));
    expect(tx.stakeholderNda.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      stakeholderId: "sh-1", documentId: document.id, bssnNumber: "BSSN-1", stakeholderNumber: "SH-1",
    }) }));
    expect(committed).toBe(true);
  });
  it("updates only the selected agreement and retains existing join rows", async () => {
    expect(await saveUnifiedNdaMetadata(parseUnifiedNdaInput(payload), actor.id)).toEqual({ id: document.id, revision: 5, created: false });
    expect(db.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.documentStakeholder.deleteMany).toHaveBeenCalledWith({ where: { documentId: document.id, stakeholderId: { notIn: ["sh-1", "sh-2"] } } });
    expect(tx.stakeholderNda.update).toHaveBeenCalledTimes(1);
    expect(tx.stakeholderNda.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: nda.id }, data: expect.objectContaining({ documentId: document.id, agreementStage: "final" }) }));
    expect(tx.stakeholderNda.update.mock.calls[0][0].data).not.toHaveProperty("selectionStatus");
    expect(tx.stakeholderNda.create).not.toHaveBeenCalled();
  });
  it("reuses an unbound legacy record without creating another NDA", async () => {
    tx.stakeholderNda.findUnique.mockResolvedValue(null);
    tx.stakeholderNda.findFirst.mockResolvedValue({ ...nda, documentId: null, selectionStatus: "unselected" });
    await saveUnifiedNdaMetadata(parseUnifiedNdaInput(payload), actor.id);
    expect(tx.stakeholderNda.update).toHaveBeenCalledTimes(1);
    expect(tx.stakeholderNda.create).not.toHaveBeenCalled();
  });
  it("rejects a stale or unrelated NDA inside the registration transaction", async () => {
    tx.stakeholderNda.findFirst.mockResolvedValueOnce({ ...nda, updatedAt: new Date("2026-12-09T02:00:00.000Z") });
    await expect(saveUnifiedNdaMetadata(parseUnifiedNdaInput(payload), actor.id)).rejects.toMatchObject({ code: "NDA_RELATION_CHANGED" });
    expect(tx.document.updateMany).toHaveBeenCalledTimes(1);
    expect(tx.stakeholderNda.update).not.toHaveBeenCalled();
    // The mock marks commit only when the actual transaction callback resolves.
    expect(committed).toBe(false);
    tx.stakeholderNda.findFirst.mockResolvedValueOnce(null);
    await expect(saveUnifiedNdaMetadata(parseUnifiedNdaInput(payload), actor.id)).rejects.toMatchObject({ code: "NDA_RELATION_CHANGED" });
    expect(committed).toBe(false);
  });
  it("does not allow a second agreement for an already bound stakeholder/document", async () => {
    await expect(saveUnifiedNdaMetadata(parseUnifiedNdaInput({ ...payload, agreement: { ...edit, nda_id: null, expected_updated_at: null } }), actor.id)).rejects.toMatchObject({ code: "DUPLICATE_NDA_NUMBER_OR_DOCUMENT" });
    expect(tx.stakeholderNda.create).not.toHaveBeenCalled();
    expect(committed).toBe(false);
  });
  it("preserves archive-only and agreement-only editing", async () => {
    await saveUnifiedNdaMetadata(parseUnifiedNdaInput({ ...payload, agreement: null }), actor.id);
    expect(tx.stakeholderNda.findUnique).not.toHaveBeenCalled();
    expect(tx.stakeholderNda.update).not.toHaveBeenCalled();
    tx.document.updateMany.mockClear();
    vi.mocked(listDocumentsFromNextcloud).mockClear();
    expect(await saveUnifiedNdaMetadata(parseUnifiedNdaInput({ ...payload, write_registry: false }), actor.id)).toEqual({ id: document.id, revision: 4, created: false });
    expect(tx.document.updateMany).not.toHaveBeenCalled();
    expect(listDocumentsFromNextcloud).not.toHaveBeenCalled();
    expect(tx.stakeholderNda.update).toHaveBeenCalledTimes(1);
  });
  it("rejects revoked permissions and does not commit partial metadata", async () => {
    vi.mocked(assertUserPermission).mockRejectedValueOnce(new UserPermissionDeniedError());
    await expect(saveUnifiedNdaMetadata(parseUnifiedNdaInput(payload), actor.id)).rejects.toBeInstanceOf(UserPermissionDeniedError);
    expect(tx.stakeholderNda.update).not.toHaveBeenCalled();
    expect(committed).toBe(false);
  });
  it("checks category write grants and same-origin before invoking the transaction", async () => {
    vi.mocked(requireServerPermission).mockResolvedValueOnce({ ok: true, actor: { ...actor,
      permissions: new Set([...unifiedNdaReadPermissions, "stakeholder-nda:update"]) } });
    expect((await POST(request())).status).toBe(403);
    expect((await POST(request(payload, "https://example.invalid"))).status).toBe(403);
    expect(db.$transaction).not.toHaveBeenCalled();
    expect((await POST(request())).status).toBe(200);
  });
});
