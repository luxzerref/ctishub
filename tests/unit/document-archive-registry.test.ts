import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: { $transaction: vi.fn() },
}));
import { prisma } from "@/lib/prisma";
import {
  ArchiveConflictError, reserveDocumentArchive, cancelDocumentArchive,
  completeDocumentArchive,
} from "@/modules/documents/document-archive";

const target = {
  folderKey: "sop", fileName: "SOP Dummy.pdf", fileId: "123",
  etag: '"v1"', revision: 1,
};
const actor = "qa";
function context(linked = false) {
  const tx = {
    document: {
      findUnique: vi.fn().mockResolvedValue({
        id: "doc-1", folderKey: "sop", fileName: target.fileName,
        providerFileId: "123", providerEtag: '"v1"',
        revision: 1, archivedAt: null, archivePendingAt: null,
        _count: { stakeholders: linked ? 1 : 0, activities: 0 },
      }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      create: vi.fn().mockResolvedValue({ id: "doc-auto" }),
    },
    auditLog: { create: vi.fn().mockResolvedValue({ id: "audit-1" }) },
  };
  vi.mocked(prisma.$transaction).mockImplementation(async (fn) =>
    (fn as unknown as (client: typeof tx) => Promise<unknown>)(tx) as never);
  return tx;
}
describe("Document archive concurrency and lifecycle", () => {
  beforeEach(() => vi.clearAllMocks());
  it("reserves unlinked file by revision and audits before MOVE", async () => {
    const tx = context();
    const result = await reserveDocumentArchive(target, actor);
    expect(result).toMatchObject({ id: "doc-1", reservedRevision: 2 });
    expect(tx.document.updateMany.mock.calls[0][0]).toMatchObject({
      where: { id: "doc-1", revision: 1, archivedAt: null, archivePendingAt: null },
    });
    expect(tx.auditLog.create.mock.calls[0][0].data.action).toBe("document.archive.requested");
  });
  it("auto-registers and reserves an unregistered file in the same transaction", async () => {
    const tx = context();
    tx.document.findUnique.mockResolvedValue(null);
    const result = await reserveDocumentArchive({
      ...target, revision: null, sizeBytes: 1337, mimeType: "application/pdf",
    }, actor);
    expect(result).toMatchObject({
      id: "doc-auto", reservedRevision: 2,
      originalFolderKey: "sop", originalFileName: target.fileName,
    });
    expect(tx.document.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        fileName: target.fileName, providerFileId: "123",
        providerEtag: '"v1"', createdById: actor,
        archivePendingAt: expect.any(Date), revision: 2,
        versions: {
          create: [{
            versionNumber: 1, providerFileId: "123", providerEtag: '"v1"',
            sizeBytes: 1337n, mimeType: "application/pdf",
          }],
        },
      }),
      select: { id: true },
    });
    expect(tx.auditLog.create.mock.calls.map(call => call[0].data.action))
      .toEqual(["document.registry.auto_created_for_archive", "document.archive.requested"]);
  });
  it("rejects unregistered files already represented by another document ID", async () => {
    const tx = context();
    tx.document.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: "another-registered-document" });
    await expect(reserveDocumentArchive({ ...target, revision: null }, actor))
      .rejects.toMatchObject({ code: "FILE_ALREADY_REGISTERED" });
    expect(tx.document.create).not.toHaveBeenCalled();
  });
  it("rejects null revision when a registered document already exists", async () => {
    context();
    await expect(reserveDocumentArchive({ ...target, revision: null }, actor))
      .rejects.toMatchObject({ code: "ARCHIVE_CONFLICT" });
  });
  it("blocks archiving a document linked to any stakeholder", async () => {
    context(true);
    await expect(reserveDocumentArchive(target, actor))
      .rejects.toBeInstanceOf(ArchiveConflictError);
  });
  it("clears metadata reservation on remote failure", async () => {
    const tx = context();
    await cancelDocumentArchive({
      id: "doc-1", reservedRevision: 2,
      originalFolderKey: "sop", originalFileName: "SOP Dummy.pdf",
    }, actor, "PROVIDER_ERROR");
    expect(tx.document.updateMany.mock.calls[0][0].data.archivePendingAt).toBeNull();
    expect(tx.auditLog.create.mock.calls[0][0].data.action).toBe("document.archive.failed");
  });
  it("retains record and versions after successful move", async () => {
    const tx = context();
    await completeDocumentArchive({
      id: "doc-1", reservedRevision: 2,
      originalFolderKey: "sop", originalFileName: "SOP Dummy.pdf",
    }, "uuid.pdf", actor);
    expect(tx.document.updateMany.mock.calls[0][0].data).toMatchObject({
      folderKey: "__archived__", fileName: "uuid.pdf",
      archivedFromFolderKey: "sop", archivedFromFileName: "SOP Dummy.pdf",
      archivedById: "qa",
    });
    expect(tx.auditLog.create.mock.calls[0][0].data.action).toBe("document.archive.completed");
  });
});
