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
