import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    stakeholder: { findUnique: vi.fn() },
    document: { findMany: vi.fn() },
  },
}));

import { prisma } from "@/lib/prisma";
import { getStakeholderLinkedDocuments } from "@/modules/documents/stakeholder-documents";

describe("Stakeholder's registered document links", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.stakeholder.findUnique).mockResolvedValue({ id: "SH-ID-6" } as never);
    vi.mocked(prisma.document.findMany).mockResolvedValue([{
      id: "doc-nda",
      title: "NDA Kementan",
      folderKey: "nda-pks",
      fileName: "NDA-Kementan.pdf",
      referenceNumber: "PERJ.641",
      documentDate: new Date("2023-09-27T00:00:00Z"),
      classification: null,
    }] as never);
  });
  it("retrieves linked document by stakeholder database ID without duplicating an NDA record", async () => {
    const docs = await getStakeholderLinkedDocuments("SH-ID-6", ["nda-pks"]);
    expect(docs).toMatchObject([{
      id: "doc-nda", folder_key: "nda-pks", file_name: "NDA-Kementan.pdf",
      document_date: "2023-09-27", reference_number: "PERJ.641",
    }]);
    expect(prisma.document.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        archivedAt: null,
        archivePendingAt: null,
        folderKey: { in: ["nda-pks"] },
        stakeholders: { some: { stakeholderId: "SH-ID-6" } },
      },
    }));
  });
  it("returns no data for an invalid stakeholder and does not query documents", async () => {
    vi.mocked(prisma.stakeholder.findUnique).mockResolvedValue(null);
    expect(await getStakeholderLinkedDocuments("not-found", ["nda-pks"])).toBeNull();
    expect(prisma.document.findMany).not.toHaveBeenCalled();
  });
  it("does not fetch a file when no document folder is permitted", async () => {
    expect(await getStakeholderLinkedDocuments("SH-ID-6", [])).toEqual([]);
    expect(prisma.document.findMany).not.toHaveBeenCalled();
  });
});
