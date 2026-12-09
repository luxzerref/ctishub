import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    document: { findUnique: vi.fn() },
    stakeholderNda: { findMany: vi.fn() },
    nextcloudFileIndex: { findUnique: vi.fn() },
    nextcloudFolderSync: { findUnique: vi.fn() },
  },
}));

import { prisma } from "@/lib/prisma";
import { getDocumentDetailFromDatabase } from "@/modules/documents/detail-read";

const record = {
  id: "doc-kementan", title: "NDA CTIS BSSN - Kementan",
  folderKey: "nda-pks", fileName: "NDA-Kementan.pdf",
  referenceNumber: "PERJ.641/BSSN/D2/PS.02.02/09/2023",
  documentDate: new Date("2023-09-27T00:00:00Z"), classification: null,
  providerFileId: "12345", providerEtag: '"abc"',
  notes: null, revision: 2, archivePendingAt: null, archivedAt: null,
  updatedAt: new Date("2026-11-22T00:00:00Z"),
  versions: [{
    versionNumber: 1, sizeBytes: 2048n, mimeType: "application/pdf",
  }],
  stakeholders: [{ stakeholder: {
    id: "sh6", code: "SH0006", name: "Kementan",
  } }],
  activities: [],
};
const cached = {
  kind: "file", fileName: "NDA-Kementan.pdf", folderKey: "nda-pks",
  sizeBytes: 4096n, providerFileId: "12345", providerEtag: '"abc"',
  modifiedAt: new Date("2026-11-23T00:00:00Z"),
  mimeType: "application/pdf",
};
describe("Fast document detail from PostgreSQL, independent of Nextcloud", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.document.findUnique).mockResolvedValue(record as never);
    vi.mocked(prisma.nextcloudFileIndex.findUnique).mockResolvedValue(cached as never);
    vi.mocked(prisma.nextcloudFolderSync.findUnique).mockResolvedValue(null);
    vi.mocked(prisma.stakeholderNda.findMany).mockResolvedValue([]);
  });
  it("shows saved metadata and stakeholder link even when no Nextcloud index exists", async () => {
    const result = await getDocumentDetailFromDatabase("nda-pks", record.fileName, {
      includeMetadata: true, useIndex: false,
    });
    expect(result).toMatchObject({
      name: record.fileName,
      size: 2048,
      registry_status: "unverified",
      registry: {
        title: record.title,
        reference_number: record.referenceNumber,
        document_date: "2023-09-27",
        stakeholders: [{ code: "SH0006", name: "Kementan" }],
      },
    });
    expect(prisma.nextcloudFileIndex.findUnique).not.toHaveBeenCalled();
    expect(prisma.document.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { folderKey_fileName: {
          folderKey: "nda-pks", fileName: record.fileName,
        } },
      }),
    );
  });
  it("shows linked metadata immediately from cached index if available", async () => {
    const result = await getDocumentDetailFromDatabase("nda-pks", record.fileName, {
      includeMetadata: true, useIndex: true,
    });
    expect(result).toMatchObject({
      size: 4096, registry_status: "linked",
      fileId: "12345", etag: '"abc"',
    });
  });
  it("projects the same formal NDA metadata by document ID without reading Nextcloud", async () => {
    vi.mocked(prisma.stakeholderNda.findMany).mockResolvedValue([{
      id: "nda-1", stakeholderId: "sh6", ndaNumber: "DUMMY-BSSN", bssnNumber: "DUMMY-BSSN",
      stakeholderNumber: "DUMMY-SH", bssnSignerName: "Pejabat A", bssnSignerTitle: "Jabatan A",
      stakeholderSignerName: "Pejabat B", stakeholderSignerTitle: "Jabatan B",
      signedAt: null, effectiveAt: null, expiresAt: null, validityType: "indefinite", classification: null,
    }] as never);
    const result = await getDocumentDetailFromDatabase("nda-pks", record.fileName, { includeMetadata: true, useIndex: true });
    expect(prisma.stakeholderNda.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { documentId: record.id } }));
    expect(result?.registry?.nda_agreements).toMatchObject([{ id: "nda-1", stakeholder_id: "sh6", bssn_number: "DUMMY-BSSN",
      stakeholder_number: "DUMMY-SH", validity_type: "indefinite", validity_status: "indefinite" }]);
  });
  it("does not disclose registered metadata to limited file readers", async () => {
    const result = await getDocumentDetailFromDatabase("nda-pks", record.fileName, {
      includeMetadata: false, useIndex: true,
    });
    expect(result).toMatchObject({ registry_status: "unregistered", registry: null });
    expect(prisma.document.findUnique).not.toHaveBeenCalled();
    expect(prisma.stakeholderNda.findMany).not.toHaveBeenCalled();
  });
  it("keeps old metadata visible but disallows destructive actions for unverified files", async () => {
    vi.mocked(prisma.nextcloudFileIndex.findUnique).mockResolvedValue(null);
    const result = await getDocumentDetailFromDatabase("nda-pks", record.fileName, {
      includeMetadata: true, useIndex: true,
    });
    expect(result?.registry_status).toBe("unverified");
    expect(result?.registry?.reference_number).toBe(record.referenceNumber);
    expect(result?.fileId).toBeNull();
    expect(result?.etag).toBeNull();
  });
  it("marks a document missing only after a successful newer folder scan", async () => {
    vi.mocked(prisma.nextcloudFileIndex.findUnique).mockResolvedValue(null);
    const sync = { status: "ok", lastAttemptAt: new Date("2026-11-24T00:00:00Z"), lastSuccessAt: new Date("2026-11-24T00:00:01Z") };
    vi.mocked(prisma.nextcloudFolderSync.findUnique).mockResolvedValue(sync as never);
    const options = { includeMetadata: true, useIndex: true };
    const missing = await getDocumentDetailFromDatabase("nda-pks", record.fileName, options);
    expect(missing?.registry_status).toBe("missing");
    expect(missing?.registry?.stakeholders).toMatchObject([{ code: "SH0006" }]);
    vi.mocked(prisma.nextcloudFolderSync.findUnique).mockResolvedValue({ ...sync, status: "error" } as never);
    expect((await getDocumentDetailFromDatabase("nda-pks", record.fileName, options))?.registry_status).toBe("unverified");
    vi.mocked(prisma.nextcloudFolderSync.findUnique).mockResolvedValue({ ...sync, lastAttemptAt: new Date("2026-11-21T00:00:00Z") } as never);
    expect((await getDocumentDetailFromDatabase("nda-pks", record.fileName, options))?.registry_status).toBe("unverified");
  });
  it("refuses a reused pathname when the requested registered ID is different", async () => {
    expect(await getDocumentDetailFromDatabase("nda-pks", record.fileName, {
      includeMetadata: true, useIndex: true, expectedDocumentId: "old-doc",
    })).toBeNull();
    expect((await getDocumentDetailFromDatabase("nda-pks", record.fileName, {
      includeMetadata: true, useIndex: true, expectedDocumentId: record.id,
    }))?.registry?.version_history).toMatchObject([{ version_number: 1, size: 2048 }]);
  });
  it("flags mismatched provider identity without overwriting metadata", async () => {
    vi.mocked(prisma.nextcloudFileIndex.findUnique).mockResolvedValue({
      ...cached, providerFileId: "99999",
    } as never);
    const result = await getDocumentDetailFromDatabase("nda-pks", record.fileName, {
      includeMetadata: true, useIndex: true,
    });
    expect(result?.registry_status).toBe("changed");
    expect(result?.registry?.reference_number).toBe(record.referenceNumber);
  });
  it("returns index-only unregistered file without creating a document", async () => {
    vi.mocked(prisma.document.findUnique).mockResolvedValue(null);
    const result = await getDocumentDetailFromDatabase("nda-pks", record.fileName, {
      includeMetadata: true, useIndex: true,
    });
    expect(result).toMatchObject({ registry_status: "unregistered", registry: null });
  });
  it("does not falsely verify a new linked upload without provider identity", async () => {
    vi.mocked(prisma.document.findUnique).mockResolvedValue({
      ...record, providerFileId: null, providerEtag: null,
    } as never);
    vi.mocked(prisma.nextcloudFileIndex.findUnique).mockResolvedValue({
      ...cached, providerFileId: null, providerEtag: null,
    } as never);
    const result = await getDocumentDetailFromDatabase("nda-pks", record.fileName, {
      includeMetadata: true, useIndex: true,
    });
    expect(result?.registry_status).toBe("unverified");
    expect(result?.registry?.stakeholders).toMatchObject([{ code: "SH0006" }]);
  });

  it("does not expose archived items and rejects invalid file locations", async () => {
    vi.mocked(prisma.document.findUnique).mockResolvedValue({
      ...record, archivedAt: new Date(),
    } as never);
    expect(await getDocumentDetailFromDatabase("nda-pks", record.fileName, {
      includeMetadata: true, useIndex: true,
    })).toBeNull();
    expect(await getDocumentDetailFromDatabase("../production", "escape.pdf", {
      includeMetadata: true, useIndex: true,
    })).toBeNull();
  });
});
