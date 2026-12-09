import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    nextcloudFileIndex: { findMany: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn(), createMany: vi.fn() },
    nextcloudFolderSync: { findUnique: vi.fn(), upsert: vi.fn() },
    document: { findMany: vi.fn() },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(),
  },
}));

import { prisma } from "@/lib/prisma";
import {
  DocumentIndexError, listIndexedDocuments, recordUploadedIndexFile, synchronizeDocumentFolder,
} from "@/modules/documents/index";
import { NextcloudError, listDocumentsFromNextcloud } from "@/modules/documents/nextcloud";
import type { DocumentFile } from "@/modules/documents/catalog";

const file: DocumentFile = {
  name: "NDA-Kementan.pdf", kind: "file", size: 1024,
  modifiedAt: "2026-11-24T00:00:00Z", mimeType: "application/pdf",
  etag: '"etag-one"', fileId: "12345",
};
const document = {
  id: "doc-1", folderKey: "nda-pks", fileName: file.name,
  title: "NDA Kementan", referenceNumber: "PERJ.641",
  providerFileId: "12345", providerEtag: '"etag-one"',
  documentDate: null, classification: null, notes: null,
  revision: 2, archivePendingAt: null,
  stakeholders: [{ stakeholder: { id: "SH6", code: "SH0006", name: "Kementan" } }],
  activities: [],
};
function txClient() {
  const tx = {
    document: { findMany: vi.fn(), updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    nextcloudFileIndex: {
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      createMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    nextcloudFolderSync: {
      findUnique: vi.fn().mockResolvedValue(null),
      upsert: vi.fn().mockResolvedValue({}),
    },
    auditLog: { create: vi.fn().mockResolvedValue({ id: "audit-1" }) },
  };
  vi.mocked(prisma.$transaction).mockImplementation(async fn =>
    (fn as unknown as (client: typeof tx) => Promise<unknown>)(tx) as never);
  return tx;
}
describe("PostgreSQL Nextcloud inventory index", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.nextcloudFileIndex.findMany).mockResolvedValue([]);
    vi.mocked(prisma.nextcloudFolderSync.findUnique).mockResolvedValue(null);
    vi.mocked(prisma.document.findMany).mockResolvedValue([document] as never);
  });
  afterEach(() => vi.unstubAllEnvs());

  it("renders registered metadata before a first successful sync without falsely marking the file missing", async () => {
    const list = await listIndexedDocuments("nda-pks", true);
    expect(list.status).toBe("never");
    expect(list.metadata_enabled).toBe(true);
    expect(list.files).toMatchObject([{
      name: file.name, registry_status: "unverified",
      registry: { title: "NDA Kementan", reference_number: "PERJ.641" },
    }]);
  });

  it("returns a complete cached list and links without ever calling WebDAV", async () => {
    vi.mocked(prisma.nextcloudFileIndex.findMany).mockResolvedValue([{
      fileName: file.name, folderKey: "nda-pks", kind: "file",
      sizeBytes: 1024n, modifiedAt: new Date(file.modifiedAt!),
      providerEtag: '"etag-one"', providerFileId: "12345",
      mimeType: "application/pdf",
    }] as never);
    vi.mocked(prisma.nextcloudFolderSync.findUnique).mockResolvedValue({
      status: "ok", lastSuccessAt: new Date("2026-11-24T01:00:00Z"), lastErrorCode: null,
    } as never);
    const list = await listIndexedDocuments("nda-pks", true);
    expect(list.status).toBe("ok");
    expect(list.files).toMatchObject([{ size: 1024, registry_status: "linked" }]);
  });

  it("does not expose private registry metadata when read permission is insufficient", async () => {
    await listIndexedDocuments("nda-pks", false);
    expect(prisma.document.findMany).not.toHaveBeenCalled();
  });

  it("publishes a complete inventory atomically and records a synced checkpoint", async () => {
    const tx = txClient();
    const lister = vi.fn().mockResolvedValue([file]) as unknown as typeof listDocumentsFromNextcloud;
    const result = await synchronizeDocumentFolder("nda-pks", "qa-admin", lister);
    expect(result.count).toBe(1);
    expect(vi.mocked(lister)).toHaveBeenCalledWith("nda-pks", process.env, fetch, 30000);
    expect(tx.nextcloudFileIndex.deleteMany).toHaveBeenCalledWith({
      where: { folderKey: "nda-pks" },
    });
    expect(tx.nextcloudFileIndex.createMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({
        providerFileId: "12345", fileName: file.name, sizeBytes: 1024n,
      })],
    });
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: "document.index.sync.completed" }),
    });
  });

  it("reconciles an unchanged renamed identity in the same index transaction", async () => {
    const tx = txClient();
    tx.document.findMany.mockResolvedValue([{ ...document, archivedAt: null, updatedAt: new Date("2026-11-23T00:00:00Z") }]);
    const renamed = { ...file, name: "NDA-renamed.pdf" };
    const lister = vi.fn().mockResolvedValue([renamed]) as unknown as typeof listDocumentsFromNextcloud;
    const result = await synchronizeDocumentFolder("nda-pks", "qa-admin", lister, true);
    expect(result.renamed).toBe(1);
    expect(tx.document.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: document.id, revision: document.revision }),
      data: { fileName: renamed.name, revision: { increment: 1 } },
    }));
    expect(tx.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ action: "document.registry.rename_reconciled", entityId: document.id }) });
  });
  it("preserves the old index when a WebDAV request times out", async () => {
    const lister = vi.fn().mockRejectedValue(
      new NextcloudError("PROVIDER_ERROR")) as unknown as typeof listDocumentsFromNextcloud;
    vi.mocked(prisma.nextcloudFolderSync.upsert).mockResolvedValue({} as never);
    await expect(synchronizeDocumentFolder("nda-pks", "qa-admin", lister))
      .rejects.toBeInstanceOf(NextcloudError);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.nextcloudFileIndex.deleteMany).not.toHaveBeenCalled();
    expect(prisma.nextcloudFolderSync.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: expect.objectContaining({ status: "error", lastErrorCode: "PROVIDER_ERROR" }),
      }),
    );
  });

  it("refuses a 500-item truncated response without erasing previously indexed rows", async () => {
    const lister = vi.fn().mockResolvedValue(
      Array.from({ length: 500 }, (_, i) => ({ ...file, name: "file-" + i + ".pdf" })),
    ) as unknown as typeof listDocumentsFromNextcloud;
    await expect(synchronizeDocumentFolder("nda-pks", "qa-admin", lister))
      .rejects.toMatchObject({ code: "INCOMPLETE_LISTING" });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("adds uploaded file conservatively without inventing ETag/FileID", async () => {
    vi.mocked(prisma.nextcloudFileIndex.upsert).mockResolvedValue({} as never);
    await recordUploadedIndexFile("sop", "SOP-Uji.pdf", 1234);
    expect(prisma.nextcloudFileIndex.upsert).toHaveBeenCalledWith({
      where: { folderKey_fileName: { folderKey: "sop", fileName: "SOP-Uji.pdf" } },
      create: expect.objectContaining({
        providerFileId: null, providerEtag: null, sizeBytes: 1234n,
      }),
      update: expect.objectContaining({
        providerFileId: null, providerEtag: null, sizeBytes: 1234n,
      }),
    });
  });

  it("rejects attempts to index arbitrary folders", async () => {
    await expect(listIndexedDocuments("../production", true))
      .rejects.toBeInstanceOf(DocumentIndexError);
    await expect(synchronizeDocumentFolder("../production", "qa"))
      .rejects.toMatchObject({ code: "INVALID_FOLDER" });
  });
});
