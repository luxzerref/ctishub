import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/documents/file-actions-authorization", () => ({ authorizeDocumentAction: vi.fn() }));
vi.mock("@/modules/documents/nextcloud-file-actions", () => ({
  fetchDocumentBytes: vi.fn(),
  resolveFileActionTarget: vi.fn(),
  FileActionError: class FileActionError extends Error {
    constructor(readonly status: number, readonly code: string) { super(code); }
  },
}));
vi.mock("@/lib/prisma", () => ({ prisma: { auditLog: { create: vi.fn() }, document: { findUnique: vi.fn() } } }));

import { GET } from "@/app/api/v1/documents/nextcloud/file/route";
import { authorizeDocumentAction } from "@/modules/documents/file-actions-authorization";
import { fetchDocumentBytes } from "@/modules/documents/nextcloud-file-actions";
import { prisma } from "@/lib/prisma";

const url = "http://localhost:3002/api/v1/documents/nextcloud/file?folder=sop&file=SOP-Test.pdf&mode=preview";
const pdf = new TextEncoder().encode("%PDF-1.7\nQA");
describe("Authenticated JUSTCTIS file view proxy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("CTIS_DOCUMENT_REGISTRY_ENABLED", "true");
    vi.stubEnv("CTIS_NEXTCLOUD_VIEW_ENABLED", "true");
    vi.mocked(authorizeDocumentAction).mockResolvedValue({ ok: true, actorId: "qa" });
    vi.mocked(fetchDocumentBytes).mockResolvedValue({
      bytes: pdf, mime: "application/pdf", fileName: "SOP-Test.pdf", etag: '"e"',
    });
    vi.mocked(prisma.auditLog.create).mockResolvedValue({ id: "a1" } as never);
    vi.mocked(prisma.document.findUnique).mockResolvedValue(null);
  });
  afterEach(() => vi.unstubAllEnvs());

  it("will not serve files with disabled flags", async () => {
    vi.stubEnv("CTIS_NEXTCLOUD_VIEW_ENABLED", "false");
    expect((await GET(new Request(url))).status).toBe(503);
    expect(fetchDocumentBytes).not.toHaveBeenCalled();
  });

  it("does not access Nextcloud without admin and category grants", async () => {
    vi.mocked(authorizeDocumentAction).mockResolvedValue({ ok: false, status: 403, message: "Denied" });
    expect((await GET(new Request(url))).status).toBe(403);
    expect(fetchDocumentBytes).not.toHaveBeenCalled();
  });

  it("audits and serves PDF inline with same-origin/no-cache headers", async () => {
    const response = await GET(new Request(url));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-disposition")).toContain("inline");
    expect(response.headers.get("x-frame-options")).toBe("SAMEORIGIN");
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(await response.text()).toContain("%PDF-1.7");
    expect(prisma.auditLog.create).toHaveBeenCalledTimes(2);
  });

  it("serves Office formats as attachment only", async () => {
    vi.mocked(fetchDocumentBytes).mockResolvedValue({
      bytes: new Uint8Array([0x50, 0x4b, 0x03, 0x04]),
      mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      fileName: "sample.docx", etag: null,
    });
    const response = await GET(new Request(url.replace("SOP-Test.pdf&mode=preview", "sample.docx&mode=download")));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-disposition")).toContain("attachment");
  });

  it("blocks a stale profile from reading a different registered file at its old location", async () => {
    vi.mocked(prisma.document.findUnique).mockResolvedValue({ id: "doc-new", providerFileId: "123", providerEtag: '"e"', archivedAt: null, archivePendingAt: null } as never);
    expect((await GET(new Request(url + "&document=doc-old"))).status).toBe(409);
    expect(fetchDocumentBytes).not.toHaveBeenCalled();
  });
  it("passes the accepted registered identity to the live file adapter", async () => {
    vi.mocked(prisma.document.findUnique).mockResolvedValue({ id: "doc-1", providerFileId: "123", providerEtag: '"e"', archivedAt: null, archivePendingAt: null } as never);
    expect((await GET(new Request(url + "&document=doc-1"))).status).toBe(200);
    expect(fetchDocumentBytes).toHaveBeenCalledWith(expect.objectContaining({
      expectedIdentity: { fileId: "123", etag: '"e"' },
    }), "preview");
  });
  it("does not leak bytes when mandatory audit is unavailable", async () => {
    vi.mocked(prisma.auditLog.create).mockRejectedValue(new Error("DB offline"));
    const response = await GET(new Request(url));
    expect(response.status).toBe(503);
    expect(fetchDocumentBytes).not.toHaveBeenCalled();
  });
});
