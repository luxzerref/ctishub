import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  document: { findUnique: vi.fn(), updateMany: vi.fn() },
  documentVersion: { findFirst: vi.fn(), create: vi.fn() },
  nextcloudFileIndex: { upsert: vi.fn() },
  auditLog: { create: vi.fn() },
  $transaction: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/modules/documents/nextcloud-file-actions", async () => ({
  ...await vi.importActual<typeof import("@/modules/documents/nextcloud-file-actions")>("@/modules/documents/nextcloud-file-actions"),
  readRemoteDocumentProperties: vi.fn(),
}));
vi.mock("@/modules/documents/file-actions-authorization", () => ({ authorizeDocumentAction: vi.fn() }));

import { confirmReplacement, parseReplacementRequest, previewReplacement } from "@/modules/documents/document-replacement";
import { readRemoteDocumentProperties } from "@/modules/documents/nextcloud-file-actions";
import { authorizeDocumentAction } from "@/modules/documents/file-actions-authorization";
import { POST } from "@/app/api/v1/documents/registry/replacement/route";

const source = {
  id: "doc-1", title: "NDA test", folderKey: "nda-pks", fileName: "nda.pdf",
  revision: 3, providerFileId: "123", providerEtag: '"old"',
  archivedAt: null, archivePendingAt: null, versions: [{ versionNumber: 1 }],
};
const candidate = { name: "nda.pdf", kind: "file" as const, fileId: "456", etag: '"new"', size: 1234, modifiedAt: null, mimeType: "application/pdf" };
const target = { documentId: source.id, folderKey: source.folderKey, fileName: source.fileName, expectedRevision: source.revision };
const confirmation = { ...target, candidateFileId: "456", candidateEtag: '"new"', reason: "Dokumen final telah diperiksa" };
const tx = {
  document: { findUnique: vi.fn(), updateMany: vi.fn() },
  documentVersion: { findFirst: vi.fn(), create: vi.fn() },
  nextcloudFileIndex: { upsert: vi.fn() },
  auditLog: { create: vi.fn() },
};
const body = {
  mode: "confirm", document_id: source.id, folder_key: source.folderKey, file_name: source.fileName,
  expected_revision: source.revision, candidate_file_id: "456", candidate_etag: '"new"',
  confirmed: true, reason: confirmation.reason,
};
function request(value: unknown, origin = "http://localhost:3002") {
  return new Request("http://localhost:3002/api/v1/documents/registry/replacement", {
    method: "POST", headers: { Origin: origin, "Sec-Fetch-Site": "same-origin", "Content-Type": "application/json" }, body: JSON.stringify(value),
  });
}

describe("Registered document replacement review", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    for (const key of ["CTIS_DOCUMENT_REGISTRY_ENABLED", "CTIS_DOCUMENT_INDEX_ENABLED", "CTIS_DOCUMENT_RELINK_ENABLED"]) vi.stubEnv(key, "true");
    db.document.findUnique.mockResolvedValue(source);
    vi.mocked(readRemoteDocumentProperties).mockResolvedValue(candidate);
    vi.mocked(authorizeDocumentAction).mockResolvedValue({ ok: true, actorId: "qa-admin" });
    db.$transaction.mockImplementation(async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx));
    tx.document.findUnique.mockResolvedValue(null);
    tx.document.updateMany.mockResolvedValue({ count: 1 });
    tx.documentVersion.findFirst.mockImplementation(async (query: { where: { documentId: unknown } }) =>
      query.where.documentId === source.id ? { versionNumber: 1, providerFileId: source.providerFileId, providerEtag: source.providerEtag } : null);
  });
  afterEach(() => vi.unstubAllEnvs());

  it("requires explicit confirmation and a reason, refusing forged fields", () => {
    expect(parseReplacementRequest(body)).toEqual({ mode: "confirm", target: confirmation });
    for (const invalid of [{ ...body, confirmed: false }, { ...body, reason: "" }, { ...body, document_id: "../doc" }, { ...body, stakeholder_ids: [] }]) {
      expect(() => parseReplacementRequest(invalid)).toThrow();
    }
  });
  it("compares identities without writing anything during review", async () => {
    expect(await previewReplacement(target)).toMatchObject({
      kind: "new_file_id", previous: { file_id: "123", version: 1 }, candidate: { file_id: "456" },
    });
    expect(db.$transaction).not.toHaveBeenCalled();
  });
  it("retains the document ID and all metadata/relations when accepting a replacement", async () => {
    expect(await confirmReplacement(confirmation, "qa-admin")).toEqual({ id: source.id, revision: 4, version: 2 });
    expect(tx.document.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: source.id, revision: 3, providerFileId: "123", providerEtag: '"old"' }),
      data: { providerFileId: "456", providerEtag: '"new"', revision: { increment: 1 } },
    }));
    expect(tx.documentVersion.create).toHaveBeenCalledTimes(1);
    expect(tx.documentVersion.create).toHaveBeenCalledWith({ data: expect.objectContaining({ documentId: source.id, versionNumber: 2, providerFileId: "456" }) });
    expect(tx.nextcloudFileIndex.upsert).toHaveBeenCalledWith(expect.objectContaining({ update: expect.objectContaining({ providerFileId: "456" }) }));
    expect(tx.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ action: "document.version.replacement_accepted", entityId: source.id, details: expect.objectContaining({ reason: confirmation.reason }) }) });
  });
  it("requires review for a changed ETag with the same file ID", async () => {
    vi.mocked(readRemoteDocumentProperties).mockResolvedValue({ ...candidate, fileId: "123" });
    expect((await previewReplacement(target)).kind).toBe("new_etag");
    await confirmReplacement({ ...confirmation, candidateFileId: "123" }, "qa-admin");
    expect(tx.documentVersion.create).toHaveBeenCalledTimes(1);
  });
  it("rejects a candidate changed after review or a stale metadata revision", async () => {
    await expect(confirmReplacement({ ...confirmation, candidateEtag: '"stale"' }, "qa-admin")).rejects.toMatchObject({ code: "CANDIDATE_CHANGED" });
    await expect(confirmReplacement({ ...confirmation, expectedRevision: 2 }, "qa-admin")).rejects.toMatchObject({ code: "REVISION_CONFLICT" });
    expect(db.$transaction).not.toHaveBeenCalled();
  });
  it("does not adopt a candidate already owned by another current or historical record", async () => {
    tx.document.findUnique.mockResolvedValueOnce({ id: "doc-other" });
    await expect(confirmReplacement(confirmation, "qa-admin")).rejects.toMatchObject({ code: "IDENTITY_IN_USE" });
    tx.documentVersion.findFirst.mockResolvedValueOnce({ id: "other-version" });
    await expect(confirmReplacement(confirmation, "qa-admin")).rejects.toMatchObject({ code: "IDENTITY_IN_USE" });
    expect(tx.document.updateMany).not.toHaveBeenCalled();
  });
  it("rejects missing baseline identity or archived documents", async () => {
    db.document.findUnique.mockResolvedValueOnce({ ...source, providerFileId: null });
    await expect(previewReplacement(target)).rejects.toMatchObject({ code: "IDENTITY_UNAVAILABLE" });
    db.document.findUnique.mockResolvedValueOnce({ ...source, archivedAt: new Date() });
    await expect(previewReplacement(target)).rejects.toMatchObject({ code: "NOT_REGISTERED" });
    expect(readRemoteDocumentProperties).not.toHaveBeenCalled();
  });
  it("fails closed on a concurrent registry modification", async () => {
    tx.document.updateMany.mockResolvedValue({ count: 0 });
    await expect(confirmReplacement(confirmation, "qa-admin")).rejects.toMatchObject({ code: "REVISION_CONFLICT" });
    expect(tx.documentVersion.create).not.toHaveBeenCalled();
    expect(tx.nextcloudFileIndex.upsert).not.toHaveBeenCalled();
  });
  it("requires both category grants and same-origin access before reading provider", async () => {
    vi.mocked(authorizeDocumentAction).mockResolvedValueOnce({ ok: true, actorId: "qa-admin" })
      .mockResolvedValueOnce({ ok: false, status: 403, message: "Denied" });
    expect((await POST(request(body))).status).toBe(403);
    expect((await POST(request(body, "https://example.invalid"))).status).toBe(403);
    expect(readRemoteDocumentProperties).not.toHaveBeenCalled();
    expect(db.$transaction).not.toHaveBeenCalled();
  });
  it("runs the approved version change through the authenticated API", async () => {
    expect((await POST(request(body))).status).toBe(200);
    expect(authorizeDocumentAction).toHaveBeenCalledWith("nda-pks", "read");
    expect(authorizeDocumentAction).toHaveBeenCalledWith("nda-pks", "archive");
    expect(tx.auditLog.create).toHaveBeenCalledTimes(1);
  });
});
