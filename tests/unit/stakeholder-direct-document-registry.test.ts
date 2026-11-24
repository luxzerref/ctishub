import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: { $transaction: vi.fn() },
}));
vi.mock("@/modules/documents/nextcloud-file-actions", () => ({
  readRemoteDocumentProperties: vi.fn(),
}));

import { prisma } from "@/lib/prisma";
import { readRemoteDocumentProperties } from "@/modules/documents/nextcloud-file-actions";
import { registerStakeholderDocumentUpload } from "@/modules/documents/registry";

const tx = {
  stakeholder: { findFirst: vi.fn() },
  document: { findUnique: vi.fn(), create: vi.fn() },
  auditLog: { create: vi.fn() },
};

describe("Explicit one-file stakeholder upload registration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tx.stakeholder.findFirst.mockResolvedValue({ id: "sh-1" });
    tx.document.findUnique.mockResolvedValue(null);
    tx.document.create.mockResolvedValue({ id: "doc-1" });
    tx.auditLog.create.mockResolvedValue({ id: "audit-1" });
    vi.mocked(prisma.$transaction).mockImplementation(async fn =>
      (fn as unknown as (transaction: typeof tx) => Promise<unknown>)(tx) as never);
    vi.mocked(readRemoteDocumentProperties).mockResolvedValue({
      name: "QA.pdf", kind: "file", fileId: "12345", etag: '"etag"',
      size: 123, mimeType: "application/pdf", modifiedAt: null,
    });
  });

  it("creates one document, one link and one audit in the same transaction", async () => {
    const result = await registerStakeholderDocumentUpload("nda-pks", "QA.pdf", 123, "sh-1", "admin-1");
    expect(result).toEqual({ linked: true, identityRecorded: true });
    expect(readRemoteDocumentProperties).toHaveBeenCalledWith("nda-pks", "QA.pdf");
    expect(tx.document.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        folderKey: "nda-pks", providerFileId: "12345",
        stakeholders: { create: [{ stakeholderId: "sh-1" }] },
      }),
      select: { id: true },
    });
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: "document.registry.upload_linked_stakeholder" }),
    });
  });

  it("preserves the link but does not assert identity when Nextcloud stat times out", async () => {
    vi.mocked(readRemoteDocumentProperties).mockRejectedValue(new Error("timeout"));
    const result = await registerStakeholderDocumentUpload("nda-pks", "QA.pdf", 123, "sh-1", "admin-1");
    expect(result).toEqual({ linked: true, identityRecorded: false });
    expect(tx.document.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        providerFileId: null, providerEtag: null,
        stakeholders: { create: [{ stakeholderId: "sh-1" }] },
      }),
    }));
  });

  it("refuses archived or absent stakeholders before creating the document", async () => {
    tx.stakeholder.findFirst.mockResolvedValue(null);
    await expect(registerStakeholderDocumentUpload("nda-pks", "QA.pdf", 123, "sh-1", "admin-1"))
      .rejects.toMatchObject({ code: "REFERENCE_NOT_FOUND" });
    expect(tx.document.create).not.toHaveBeenCalled();
  });
});
