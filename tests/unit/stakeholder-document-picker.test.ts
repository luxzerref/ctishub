import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  stakeholder: { findFirst: vi.fn() },
  document: { findMany: vi.fn(), findUnique: vi.fn() },
  documentVersion: { findFirst: vi.fn(), findMany: vi.fn() },
  nextcloudFileIndex: { findMany: vi.fn(), findUnique: vi.fn() },
  nextcloudFolderSync: { findUnique: vi.fn() },
  $transaction: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/modules/auth/authorization", () => ({
  requireServerPermission: vi.fn(), assertUserPermission: vi.fn(),
  UserPermissionDeniedError: class UserPermissionDeniedError extends Error {},
}));
vi.mock("@/modules/documents/nextcloud-file-actions", async () => ({
  ...await vi.importActual<typeof import("@/modules/documents/nextcloud-file-actions")>("@/modules/documents/nextcloud-file-actions"),
  readRemoteDocumentProperties: vi.fn(),
}));

import { requireServerPermission, assertUserPermission, UserPermissionDeniedError } from "@/modules/auth/authorization";
import { readRemoteDocumentProperties } from "@/modules/documents/nextcloud-file-actions";
import {
  attachStakeholderDocument, listStakeholderDocumentCandidates, parseAttachDocument,
  stakeholderDocumentLinkPermissions,
} from "@/modules/documents/stakeholder-document-picker";
import { GET, POST } from "@/app/api/v1/stakeholders/[id]/documents/attach/route";

const stakeholderId = "stakeholder-1";
const actorId = "qa-admin";
const record = {
  id: "document-1", revision: 3, title: "NDA Dummy", fileName: "nda.pdf",
  referenceNumber: "DUMMY-1", documentDate: new Date("2026-01-01T00:00:00Z"),
  providerFileId: "123", providerEtag: '"old"',
  archivedAt: null, archivePendingAt: null, updatedAt: new Date("2026-12-01T00:00:00Z"),
  stakeholders: [], _count: { stakeholders: 2 },
};
const cached = { fileName: "nda.pdf", kind: "file", providerFileId: "123", providerEtag: '"old"' };
const remote = { name: "nda.pdf", kind: "file" as const, fileId: "123", etag: '"old"', size: 1200, modifiedAt: null, mimeType: "application/pdf" };
const input = { documentId: record.id, expectedRevision: 3, folderKey: "nda-pks", fileName: "nda.pdf", fileId: "123", etag: '"old"' };
const body = { document_id: record.id, expected_revision: 3, folder_key: "nda-pks", file_name: "nda.pdf", file_id: "123", etag: '"old"', confirmed: true };
const tx = {
  stakeholder: { findFirst: vi.fn() },
  document: { findUnique: vi.fn(), updateMany: vi.fn(), create: vi.fn() },
  documentVersion: { findFirst: vi.fn() },
  nextcloudFileIndex: { findUnique: vi.fn() },
  documentStakeholder: { create: vi.fn() },
  auditLog: { create: vi.fn() },
};
const endpoint = "http://localhost:3002/api/v1/stakeholders/stakeholder-1/documents/attach";
const ctx = { params: Promise.resolve({ id: stakeholderId }) };
const actor = { id: actorId, email: "qa@example.invalid", fullName: "QA", permissions: new Set(stakeholderDocumentLinkPermissions("nda-pks")) };
function post(payload: unknown = body, origin = "http://localhost:3002") {
  return new Request(endpoint, {
    method: "POST",
    headers: { Origin: origin, "Sec-Fetch-Site": "same-origin", "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}
function unregistered() {
  db.document.findUnique.mockResolvedValue(null);
  tx.document.findUnique.mockResolvedValue(null);
  db.nextcloudFileIndex.findUnique.mockResolvedValue(cached);
  tx.nextcloudFileIndex.findUnique.mockResolvedValue(cached);
  return { ...input, documentId: null, expectedRevision: null };
}

describe("Attach existing Pusat Dokumen files to a stakeholder", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("CTIS_DOCUMENT_REGISTRY_ENABLED", "true");
    vi.stubEnv("CTIS_DOCUMENT_INDEX_ENABLED", "true");
    vi.stubEnv("CTIS_NEXTCLOUD_UPLOAD_ENABLED", "false");
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor });
    db.stakeholder.findFirst.mockResolvedValue({ id: stakeholderId });
    tx.stakeholder.findFirst.mockResolvedValue({ id: stakeholderId });
    db.document.findUnique.mockResolvedValue(record);
    tx.document.findUnique.mockResolvedValue(record);
    db.document.findMany.mockResolvedValue([record]);
    db.nextcloudFileIndex.findMany.mockResolvedValue([cached]);
    db.nextcloudFolderSync.findUnique.mockResolvedValue(null);
    db.documentVersion.findMany.mockResolvedValue([]);
    db.documentVersion.findFirst.mockResolvedValue(null);
    tx.documentVersion.findFirst.mockResolvedValue(null);
    tx.document.updateMany.mockResolvedValue({ count: 1 });
    tx.document.create.mockResolvedValue({ id: "document-new", revision: 1 });
    vi.mocked(readRemoteDocumentProperties).mockResolvedValue(remote);
    db.$transaction.mockImplementation(async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx));
  });
  afterEach(() => vi.unstubAllEnvs());

  it("lists registered metadata from PostgreSQL without a Nextcloud call", async () => {
    expect(await listStakeholderDocumentCandidates(stakeholderId, "nda-pks")).toEqual([
      expect.objectContaining({ document_id: record.id, file_name: record.fileName, title: record.title,
        linked_count: 2, already_linked: false, blocked_reason: null, expected_revision: 3 }),
    ]);
    expect(readRemoteDocumentProperties).not.toHaveBeenCalled();
    expect(db.$transaction).not.toHaveBeenCalled();
  });
  it("marks existing links, changed identities and unknown original identities", async () => {
    db.document.findMany.mockResolvedValueOnce([{ ...record, stakeholders: [{ stakeholderId }] }]);
    expect((await listStakeholderDocumentCandidates(stakeholderId, "nda-pks"))[0].already_linked).toBe(true);
    db.nextcloudFileIndex.findMany.mockResolvedValueOnce([{ ...cached, providerFileId: "456" }]);
    expect((await listStakeholderDocumentCandidates(stakeholderId, "nda-pks"))[0].blocked_reason).toContain("Identitas berubah");
    db.document.findMany.mockResolvedValueOnce([{ ...record, providerFileId: null }]);
    expect((await listStakeholderDocumentCandidates(stakeholderId, "nda-pks"))[0].blocked_reason).toContain("Identitas awal");
  });
  it("includes an indexed but unregistered file and blocks an identity owned elsewhere", async () => {
    db.document.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([]);
    expect(await listStakeholderDocumentCandidates(stakeholderId, "nda-pks")).toEqual([
      expect.objectContaining({ document_id: null, file_name: record.fileName, blocked_reason: null }),
    ]);
    db.document.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([{ providerFileId: "123" }]);
    expect((await listStakeholderDocumentCandidates(stakeholderId, "nda-pks"))[0].blocked_reason).toContain("Identitas sudah terkait");
  });
  it("adds only one join row and a revision, preserving existing metadata and activity relations", async () => {
    expect(await attachStakeholderDocument(stakeholderId, input, actorId)).toEqual({
      id: record.id, revision: 4, created: false, already_linked: false,
    });
    expect(readRemoteDocumentProperties).toHaveBeenCalledExactlyOnceWith("nda-pks", "nda.pdf");
    expect(tx.document.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: record.id, revision: 3, providerFileId: "123", providerEtag: '"old"' }),
      data: { revision: { increment: 1 } },
    }));
    expect(tx.documentStakeholder.create).toHaveBeenCalledExactlyOnceWith({ data: { documentId: record.id, stakeholderId } });
    expect(tx.document.create).not.toHaveBeenCalled();
    expect(tx.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      actorId, action: "document.registry.stakeholder_attached", entityId: record.id,
    }) });
    expect(assertUserPermission).toHaveBeenCalledTimes(actor.permissions.size);
  });
  it("treats repeated confirmation of the same link as a no-op", async () => {
    const linked = { ...record, revision: 4, stakeholders: [{ stakeholderId }] };
    db.document.findUnique.mockResolvedValue(linked);
    tx.document.findUnique.mockResolvedValue(linked);
    expect(await attachStakeholderDocument(stakeholderId, input, actorId)).toMatchObject({ already_linked: true, revision: 4 });
    expect(tx.document.updateMany).not.toHaveBeenCalled();
    expect(tx.documentStakeholder.create).not.toHaveBeenCalled();
    expect(tx.auditLog.create).not.toHaveBeenCalled();
    expect(readRemoteDocumentProperties).not.toHaveBeenCalled();
  });
  it("creates only one registration and version for a verified unregistered indexed file", async () => {
    expect(await attachStakeholderDocument(stakeholderId, unregistered(), actorId)).toEqual({
      id: "document-new", revision: 1, created: true, already_linked: false,
    });
    expect(tx.document.create).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      data: expect.objectContaining({ providerFileId: "123", providerEtag: '"old"',
        stakeholders: { create: { stakeholderId } },
        versions: { create: expect.objectContaining({ versionNumber: 1, sizeBytes: 1200n }) },
      }),
    }));
    expect(tx.document.updateMany).not.toHaveBeenCalled();
    expect(tx.documentStakeholder.create).not.toHaveBeenCalled();
  });
  it("refuses unregistered files with a current or historical owner", async () => {
    const candidate = unregistered();
    db.document.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: "other-doc" });
    await expect(attachStakeholderDocument(stakeholderId, candidate, actorId)).rejects.toMatchObject({ code: "IDENTITY_IN_USE" });
    db.documentVersion.findFirst.mockResolvedValueOnce({ id: "old-version" });
    await expect(attachStakeholderDocument(stakeholderId, candidate, actorId)).rejects.toMatchObject({ code: "IDENTITY_IN_USE" });
    expect(readRemoteDocumentProperties).not.toHaveBeenCalled();
    expect(tx.document.create).not.toHaveBeenCalled();
  });
  it("does not attach a changed or missing file", async () => {
    vi.mocked(readRemoteDocumentProperties).mockResolvedValueOnce({ ...remote, fileId: "456" });
    await expect(attachStakeholderDocument(stakeholderId, input, actorId)).rejects.toMatchObject({ code: "CANDIDATE_CHANGED" });
    vi.mocked(readRemoteDocumentProperties).mockRejectedValueOnce(new Error("Provider unavailable"));
    await expect(attachStakeholderDocument(stakeholderId, input, actorId)).rejects.toThrow();
    expect(db.$transaction).not.toHaveBeenCalled();
  });
  it("rejects archived stakeholders, stale revisions and concurrently changed registrations", async () => {
    db.stakeholder.findFirst.mockResolvedValueOnce(null);
    await expect(attachStakeholderDocument(stakeholderId, input, actorId)).rejects.toMatchObject({ code: "STAKEHOLDER_NOT_FOUND" });
    await expect(attachStakeholderDocument(stakeholderId, { ...input, expectedRevision: 2 }, actorId)).rejects.toMatchObject({ code: "CANDIDATE_CHANGED" });
    tx.document.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(attachStakeholderDocument(stakeholderId, input, actorId)).rejects.toMatchObject({ code: "CANDIDATE_CHANGED" });
    expect(tx.documentStakeholder.create).not.toHaveBeenCalled();
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });
  it("requires live permission at commit and refuses invalid category or unconfirmed payload", async () => {
    vi.mocked(assertUserPermission).mockRejectedValueOnce(new UserPermissionDeniedError());
    await expect(attachStakeholderDocument(stakeholderId, input, actorId)).rejects.toBeInstanceOf(UserPermissionDeniedError);
    expect(tx.documentStakeholder.create).not.toHaveBeenCalled();
    for (const bad of [{ ...body, confirmed: false }, { ...body, folder_key: "sop" }, { ...body, file_name: "../nda.pdf" }, { ...body, stakeholder_ids: [] }]) {
      expect(() => parseAttachDocument(bad)).toThrow();
    }
  });
  it("enforces category grants and same-origin requests before reading provider", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor: { ...actor, permissions: new Set(["documents:read"]) } });
    expect((await GET(new Request(endpoint + "?folder=nda-pks"), ctx)).status).toBe(403);
    expect((await POST(post(), ctx)).status).toBe(403);
    expect((await POST(post(body, "https://example.invalid"), ctx)).status).toBe(403);
    expect(readRemoteDocumentProperties).not.toHaveBeenCalled();
    expect(db.document.findMany).not.toHaveBeenCalled();
  });
  it("works without the upload flag and refreshes via the authenticated API", async () => {
    expect((await GET(new Request(endpoint + "?folder=nda-pks"), ctx)).status).toBe(200);
    const response = await POST(post(), ctx);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ data: { id: record.id, revision: 4, created: false } });
    expect(tx.documentStakeholder.create).toHaveBeenCalledTimes(1);
  });
});
