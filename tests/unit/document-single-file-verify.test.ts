import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    document: { findUnique: vi.fn() },
    nextcloudFileIndex: { upsert: vi.fn() },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(),
  },
}));

import { prisma } from "@/lib/prisma";
import type { DocumentFile } from "@/modules/documents/catalog";
import { readRemoteDocumentProperties } from "@/modules/documents/nextcloud-file-actions";
import { DocumentVerifyError, verifyRegisteredDocumentFile } from "@/modules/documents/verify-file";

const oldDoc = {
  id: "doc-123", revision: 5, providerFileId: "12345",
  providerEtag: '"etag-one"', archivedAt: null, archivePendingAt: null,
};
const file: DocumentFile = {
  name: "NDA-Kementan.pdf", kind: "file", size: 1256,
  fileId: "12345", etag: '"etag-one"',
  modifiedAt: "2026-11-24T00:00:00.000Z", mimeType: "application/pdf",
};
const target = {
  folderKey: "nda-pks", fileName: file.name,
  documentId: oldDoc.id, expectedRevision: oldDoc.revision,
};
function fakeTransaction() {
  const tx = {
    document: { findUnique: vi.fn().mockResolvedValue(oldDoc) },
    nextcloudFileIndex: { upsert: vi.fn().mockResolvedValue({ id: "index-1" }) },
    auditLog: { create: vi.fn().mockResolvedValue({ id: "audit-1" }) },
  };
  vi.mocked(prisma.$transaction).mockImplementation(async fn =>
    (fn as unknown as (p: typeof tx) => Promise<unknown>)(tx) as never);
  return tx;
}
describe("Verify one registered Nextcloud file without a folder listing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.document.findUnique).mockResolvedValue(oldDoc as never);
  });

  it("matches stable File ID and ETag, updates only index + audit", async () => {
    const tx = fakeTransaction();
    const stat = vi.fn().mockResolvedValue(file) as unknown as typeof readRemoteDocumentProperties;
    const result = await verifyRegisteredDocumentFile(target, "qa-admin", stat);
    expect(result.verified).toBe(true);
    expect(stat).toHaveBeenCalledWith("nda-pks", file.name);
    expect(tx.nextcloudFileIndex.upsert).toHaveBeenCalledWith({
      where: { folderKey_fileName: { folderKey: "nda-pks", fileName: file.name } },
      create: expect.objectContaining({
        providerFileId: "12345", providerEtag: '"etag-one"',
        sizeBytes: 1256n, kind: "file",
      }),
      update: expect.objectContaining({
        providerFileId: "12345", providerEtag: '"etag-one"',
        sizeBytes: 1256n, kind: "file",
      }),
    });
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: "document.index.single_file_verified",
        entityId: "doc-123",
      }),
    });
    // Intentionally never updates metadata, versions, or stakeholder joins.
    expect(Object.keys(tx)).toEqual(["document", "nextcloudFileIndex", "auditLog"]);
    expect(tx.document.findUnique).toHaveBeenCalledTimes(1);
  });

  it("refuses renamed/replaced provider identity without modifying index", async () => {
    const tx = fakeTransaction();
    const stat = vi.fn().mockResolvedValue({
      ...file, fileId: "99999",
    }) as unknown as typeof readRemoteDocumentProperties;
    await expect(verifyRegisteredDocumentFile(target, "qa-admin", stat))
      .rejects.toMatchObject({ code: "IDENTITY_CHANGED" });
    expect(tx.nextcloudFileIndex.upsert).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("refuses a modified ETag even when File ID stays identical", async () => {
    const stat = vi.fn().mockResolvedValue({
      ...file, etag: '"changed"',
    }) as unknown as typeof readRemoteDocumentProperties;
    await expect(verifyRegisteredDocumentFile(target, "qa-admin", stat))
      .rejects.toBeInstanceOf(DocumentVerifyError);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("refuses any record without historical ID/ETag", async () => {
    vi.mocked(prisma.document.findUnique).mockResolvedValue({
      ...oldDoc, providerFileId: null,
    } as never);
    const stat = vi.fn() as unknown as typeof readRemoteDocumentProperties;
    await expect(verifyRegisteredDocumentFile(target, "qa-admin", stat))
      .rejects.toMatchObject({ code: "IDENTITY_UNAVAILABLE" });
    expect(stat).not.toHaveBeenCalled();
  });

  it("rejects a stale document revision before sending WebDAV request", async () => {
    const stat = vi.fn() as unknown as typeof readRemoteDocumentProperties;
    await expect(verifyRegisteredDocumentFile({ ...target, expectedRevision: 4 }, "qa", stat))
      .rejects.toMatchObject({ code: "REVISION_CONFLICT" });
    expect(stat).not.toHaveBeenCalled();
  });

  it("refuses concurrent metadata change before index commit", async () => {
    const tx = fakeTransaction();
    tx.document.findUnique.mockResolvedValue({ ...oldDoc, revision: 6 });
    const stat = vi.fn().mockResolvedValue(file) as unknown as typeof readRemoteDocumentProperties;
    await expect(verifyRegisteredDocumentFile(target, "qa", stat))
      .rejects.toMatchObject({ code: "REVISION_CONFLICT" });
    expect(tx.nextcloudFileIndex.upsert).not.toHaveBeenCalled();
  });

  it("does not verify archived records or arbitrary folder paths", async () => {
    vi.mocked(prisma.document.findUnique).mockResolvedValue({
      ...oldDoc, archivedAt: new Date(),
    } as never);
    const stat = vi.fn() as unknown as typeof readRemoteDocumentProperties;
    await expect(verifyRegisteredDocumentFile(target, "qa", stat))
      .rejects.toMatchObject({ code: "NOT_REGISTERED" });
    await expect(verifyRegisteredDocumentFile({ ...target, folderKey: "../outside" }, "qa", stat))
      .rejects.toThrow();
    expect(stat).not.toHaveBeenCalled();
  });
});
