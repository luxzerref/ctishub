import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: { document: { findUnique: vi.fn() }, auditLog: { create: vi.fn() }, $transaction: vi.fn() },
}));
vi.mock("@/modules/documents/nextcloud", () => ({
  listDocumentsFromNextcloud: vi.fn(),
}));

import { prisma } from "@/lib/prisma";
import { listDocumentsFromNextcloud } from "@/modules/documents/nextcloud";
import {
  DocumentRelinkError, exactProviderCandidates, findDocumentRelinkCandidates,
  parseRelinkInput, relinkDocument,
} from "@/modules/documents/relink";
import type { DocumentFile } from "@/modules/documents/catalog";

const candidate: DocumentFile = {
  name: "NDA KPK signed (renamed).pdf", kind: "file", size: 2048, modifiedAt: null,
  mimeType: "application/pdf", fileId: "12345", etag: '"new"',
};
const oldDocument = {
  id: "doc-123", title: "NDA KPK", folderKey: "nda-pks",
  fileName: "NDA KPK_signed (1).pdf",
  providerFileId: "12345", providerEtag: '"old"', revision: 3,
  archivedAt: null, archivePendingAt: null,
};
const input = {
  documentId: "doc-123", expectedRevision: 3,
  candidateFolderKey: "nda-pks", candidateFileName: candidate.name,
  candidateFileId: "12345", candidateEtag: '"new"',
};

describe("Manual repair of renamed Nextcloud document links", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("CTIS_DOCUMENT_INDEX_ENABLED", "false");
    vi.mocked(prisma.document.findUnique).mockResolvedValue(oldDocument as never);
    vi.mocked(listDocumentsFromNextcloud).mockResolvedValue([candidate]);
  });

  afterEach(() => vi.unstubAllEnvs());

  it("matches exact file ID only; never by similar title or original filename", () => {
    expect(exactProviderCandidates([candidate], "12345", "nda-pks")).toHaveLength(1);
    expect(exactProviderCandidates([candidate], "99999", "nda-pks")).toHaveLength(0);
    expect(exactProviderCandidates([{ ...candidate, fileId: null }], "12345", "nda-pks"))
      .toHaveLength(0);
  });

  it("rejects traversal, unknown folders, unverified ids and forged fields", () => {
    const data = {
      document_id: input.documentId, expected_revision: input.expectedRevision,
      candidate_folder_key: input.candidateFolderKey,
      candidate_file_name: input.candidateFileName,
      candidate_file_id: input.candidateFileId,
      candidate_etag: input.candidateEtag,
    };
    expect(parseRelinkInput(data)).toEqual(input);
    for (const bad of [
      { ...data, candidate_folder_key: "../sop" },
      { ...data, candidate_file_name: "../evil.pdf" },
      { ...data, candidate_file_name: "s%2Fevil.pdf" },
      { ...data, candidate_file_id: "12345 OR 1=1" },
      { ...data, expected_revision: 0 },
      { ...data, hacked: "true" },
    ]) expect(() => parseRelinkInput(bad)).toThrow();
  });

  it("refuses a truncated folder listing rather than assuming the original is missing", async () => {
    vi.mocked(listDocumentsFromNextcloud).mockResolvedValue(
      Array.from({ length: 500 }, (_, i) => ({ ...candidate, name: "file-" + i + ".pdf" })),
    );
    await expect(findDocumentRelinkCandidates("doc-123", ["nda-pks"]))
      .rejects.toMatchObject({ code: "LISTING_INCOMPLETE" });
  });

  it("finds renamed file in same folder, preserving source document id", async () => {
    const result = await findDocumentRelinkCandidates("doc-123", ["nda-pks"]);
    expect(result.document.id).toBe("doc-123");
    expect(result.candidates).toMatchObject([{
      file_name: candidate.name, file_id: "12345", folder_key: "nda-pks",
    }]);
  });

  it("finds moved file in another known category by file ID", async () => {
    vi.mocked(listDocumentsFromNextcloud).mockImplementation(async key =>
      key === "sop" ? [candidate] : [],
    );
    const result = await findDocumentRelinkCandidates("doc-123", ["nda-pks", "sop"]);
    expect(result.candidates).toHaveLength(1);
    expect(result.candidates[0].folder_key).toBe("sop");
    expect(result.folders_scanned).toBe(2);
  });

  it("refuses relink if source filename still exists", async () => {
    vi.mocked(listDocumentsFromNextcloud).mockResolvedValue([
      candidate, { ...candidate, name: oldDocument.fileName },
    ]);
    await expect(findDocumentRelinkCandidates("doc-123", ["nda-pks"]))
      .rejects.toMatchObject({ code: "NOT_MISSING" });
  });

  it("finds the original file when the old name now belongs to a different identity", async () => {
    vi.mocked(listDocumentsFromNextcloud).mockResolvedValue([
      candidate, { ...candidate, name: oldDocument.fileName, fileId: "98765" },
    ]);
    expect((await findDocumentRelinkCandidates("doc-123", ["nda-pks"])).candidates).toMatchObject([{ file_id: "12345", file_name: candidate.name }]);
  });
  it("reconciles both index locations without adopting changed ETag", async () => {
    vi.stubEnv("CTIS_DOCUMENT_INDEX_ENABLED", "true");
    vi.mocked(listDocumentsFromNextcloud).mockResolvedValue([
      candidate, { ...candidate, name: oldDocument.fileName, fileId: "98765" },
    ]);
    const tx = {
      document: { findUnique: vi.fn().mockResolvedValue(null), updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
      nextcloudFileIndex: { deleteMany: vi.fn(), upsert: vi.fn() },
      auditLog: { create: vi.fn() },
    };
    vi.mocked(prisma.$transaction).mockImplementation(async fn =>
      (fn as unknown as (client: typeof tx) => Promise<unknown>)(tx) as never);
    await relinkDocument(input, "qa-admin");
    expect(tx.nextcloudFileIndex.upsert).toHaveBeenCalledTimes(2);
    expect(tx.nextcloudFileIndex.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { folderKey_fileName: { folderKey: "nda-pks", fileName: oldDocument.fileName } },
      update: expect.objectContaining({ providerFileId: "98765" }),
    }));
    expect(tx.document.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: {
      folderKey: "nda-pks", fileName: candidate.name, revision: { increment: 1 },
    } }));
  });
  it("refuses source document without stable provider identity", async () => {
    vi.mocked(prisma.document.findUnique).mockResolvedValue({
      ...oldDocument, providerFileId: null,
    } as never);
    await expect(findDocumentRelinkCandidates("doc-123", ["nda-pks"]))
      .rejects.toMatchObject({ code: "FILE_ID_UNAVAILABLE" });
  });

  it("uses revision CAS + transaction audit while preserving join tables and versions", async () => {
    const tx = {
      document: {
        findUnique: vi.fn().mockResolvedValue(null),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      auditLog: { create: vi.fn().mockResolvedValue({ id: "audit-123" }) },
    };
    vi.mocked(prisma.$transaction).mockImplementation(async fn =>
      (fn as unknown as (client: typeof tx) => Promise<unknown>)(tx) as never);
    const result = await relinkDocument(input, "qa-admin");
    expect(result).toMatchObject({
      id: "doc-123", folder_key: "nda-pks",
      file_name: candidate.name, revision: 4,
    });
    expect(tx.document.updateMany).toHaveBeenCalledWith({
      where: expect.objectContaining({
        id: "doc-123", revision: 3, providerFileId: "12345",
        archivedAt: null, archivePendingAt: null,
      }),
      data: {
        folderKey: "nda-pks", fileName: candidate.name,
        revision: { increment: 1 },
      },
    });
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: "document.registry.relinked",
        entityId: "doc-123",
        details: expect.objectContaining({
          old_file_name: oldDocument.fileName,
          new_file_name: candidate.name,
          reason: "provider_file_id_match", requires_version_review: true,
        }),
      }),
    });
    expect(listDocumentsFromNextcloud).toHaveBeenCalledTimes(1);
  });

  it("blocks moving a document with a formal NDA record outside its NDA category", async () => {
    vi.mocked(listDocumentsFromNextcloud).mockImplementation(async key => key === "sop" ? [candidate] : []);
    const tx = { stakeholderNda: { count: vi.fn().mockResolvedValue(1) }, document: { updateMany: vi.fn() } };
    vi.mocked(prisma.$transaction).mockImplementation(async fn =>
      (fn as unknown as (client: typeof tx) => Promise<unknown>)(tx) as never);
    await expect(relinkDocument({ ...input, candidateFolderKey: "sop" }, "qa-admin")).rejects.toMatchObject({ code: "NDA_LINK_REQUIRED" });
    expect(tx.document.updateMany).not.toHaveBeenCalled();
  });
  it("rejects misleading identities and stale metadata before transaction", async () => {
    await expect(relinkDocument({ ...input, candidateFileId: "99887" }, "qa"))
      .rejects.toBeInstanceOf(DocumentRelinkError);
    await expect(relinkDocument({ ...input, expectedRevision: 2 }, "qa"))
      .rejects.toMatchObject({ code: "REVISION_CONFLICT" });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
