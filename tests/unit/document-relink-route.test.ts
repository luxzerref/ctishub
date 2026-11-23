import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/auth/authorization", () => ({
  requireServerPermission: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    document: { findUnique: vi.fn() },
    auditLog: { create: vi.fn() },
  },
}));
vi.mock("@/modules/documents/relink", () => ({
  findDocumentRelinkCandidates: vi.fn(),
  parseRelinkInput: vi.fn(() => ({
    documentId: "doc-123", expectedRevision: 3,
    candidateFolderKey: "nda-pks", candidateFileName: "KPK renamed.pdf",
    candidateFileId: "12345", candidateEtag: '"e1"',
  })),
  relinkDocument: vi.fn(),
  DocumentRelinkError: class DocumentRelinkError extends Error {
    constructor(readonly status: number, readonly code: string) { super(code); }
  },
}));

import { GET, POST } from "@/app/api/v1/documents/registry/relink/route";
import { requireServerPermission } from "@/modules/auth/authorization";
import { prisma } from "@/lib/prisma";
import { findDocumentRelinkCandidates, relinkDocument } from "@/modules/documents/relink";

const url = "http://localhost:3002/api/v1/documents/registry/relink";
const actor = { id: "qa", email: "qa@example.invalid", fullName: "QA", permissions: new Set<string>() };
const request = (body: unknown = {}) => new Request(url, {
  method: "POST",
  headers: {
    Origin: "http://localhost:3002", "Sec-Fetch-Site": "same-origin",
    "Content-Type": "application/json",
  },
  body: JSON.stringify(body),
});

describe("Repair-link permissions and audit API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("CTIS_DOCUMENT_REGISTRY_ENABLED", "true");
    vi.stubEnv("CTIS_DOCUMENT_RELINK_ENABLED", "true");
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor });
    vi.mocked(prisma.document.findUnique).mockResolvedValue({ folderKey: "nda-pks" } as never);
    vi.mocked(prisma.auditLog.create).mockResolvedValue({ id: "a" } as never);
    vi.mocked(findDocumentRelinkCandidates).mockResolvedValue({
      document: {
        id: "doc-123", title: "NDA KPK", file_name: "NDA old.pdf",
        folder_key: "nda-pks", revision: 3,
      },
      candidates: [],
      folders_scanned: 12,
    });
    vi.mocked(relinkDocument).mockResolvedValue({
      id: "doc-123", revision: 4, folder_key: "nda-pks", file_name: "KPK renamed.pdf",
    });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("requires explicit QA flag", async () => {
    vi.stubEnv("CTIS_DOCUMENT_RELINK_ENABLED", "false");
    expect((await GET(new Request(url + "?document_id=doc-123"))).status).toBe(503);
    expect((await POST(request())).status).toBe(503);
  });
  it("rejects non-admins before any lookup", async () => {
    vi.mocked(requireServerPermission).mockResolvedValueOnce({ ok: false, status: 403 });
    expect((await GET(new Request(url + "?document_id=doc-123"))).status).toBe(403);
    expect(prisma.document.findUnique).not.toHaveBeenCalled();
  });
  it("only searches authorized document folders and audits the lookup", async () => {
    const response = await GET(new Request(url + "?document_id=doc-123"));
    expect(response.status).toBe(200);
    expect(findDocumentRelinkCandidates).toHaveBeenCalledWith("doc-123",
      expect.arrayContaining(["nda-pks", "sop"]));
    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: "document.registry.relink_search" }),
    });
  });
  it("requires same-origin POST and never guesses a new document identity", async () => {
    const otherOrigin = new Request(url, {
      method: "POST", headers: {
        Origin: "https://attacker.invalid",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    });
    expect((await POST(otherOrigin)).status).toBe(403);
    expect(relinkDocument).not.toHaveBeenCalled();
  });
  it("checks category rights before updating a document", async () => {
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(relinkDocument).toHaveBeenCalledWith(
      expect.objectContaining({ documentId: "doc-123" }), "qa",
    );
  });
  it("denies insufficient NDA write permissions on relink", async () => {
    vi.mocked(requireServerPermission).mockImplementation(async permission =>
      permission === "stakeholder-nda:create"
        ? { ok: false, status: 403 } : { ok: true, actor },
    );
    expect((await POST(request())).status).toBe(403);
    expect(relinkDocument).not.toHaveBeenCalled();
  });
});
