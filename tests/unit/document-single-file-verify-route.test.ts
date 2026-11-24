import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/documents/file-actions-authorization", () => ({
  authorizeDocumentAction: vi.fn(),
}));
vi.mock("@/modules/auth/authorization", () => ({
  requireServerPermission: vi.fn(),
}));
vi.mock("@/modules/documents/verify-file", () => ({
  verifyRegisteredDocumentFile: vi.fn(),
  DocumentVerifyError: class DocumentVerifyError extends Error {
    constructor(readonly code: string) { super(code); }
  },
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { auditLog: { create: vi.fn() } },
}));

import { POST } from "@/app/api/v1/documents/nextcloud/verify/route";
import { authorizeDocumentAction } from "@/modules/documents/file-actions-authorization";
import { requireServerPermission } from "@/modules/auth/authorization";
import { verifyRegisteredDocumentFile } from "@/modules/documents/verify-file";
import { prisma } from "@/lib/prisma";

const url = "http://localhost:3002/api/v1/documents/nextcloud/verify";
const actor = { id: "qa-admin", email: "qa@example.invalid", fullName: "QA", permissions: new Set<string>() };
const payload = {
  folder_key: "nda-pks", file_name: "NDA-Kementan.pdf",
  document_id: "doc-123", expected_revision: 5,
};
function request(data: unknown = payload, origin = "http://localhost:3002") {
  return new Request(url, {
    method: "POST",
    headers: {
      Origin: origin, "Sec-Fetch-Site": origin === "http://localhost:3002" ? "same-origin" : "cross-site",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(data),
  });
}
describe("Audited single-file verification endpoint", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("CTIS_DOCUMENT_REGISTRY_ENABLED", "true");
    vi.stubEnv("CTIS_DOCUMENT_INDEX_ENABLED", "true");
    vi.mocked(authorizeDocumentAction).mockResolvedValue({ ok: true, actorId: "qa-admin" });
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor });
    vi.mocked(prisma.auditLog.create).mockResolvedValue({ id: "audit" } as never);
    vi.mocked(verifyRegisteredDocumentFile).mockResolvedValue({
      verified: true, verified_at: "2026-11-24T10:00:00.000Z",
    });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("enforces the index/registry flags", async () => {
    vi.stubEnv("CTIS_DOCUMENT_INDEX_ENABLED", "false");
    expect((await POST(request())).status).toBe(503);
    expect(verifyRegisteredDocumentFile).not.toHaveBeenCalled();
  });
  it("checks live admin+category permission and audit before remote verification", async () => {
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(verifyRegisteredDocumentFile).toHaveBeenCalledWith(
      { folderKey: "nda-pks", fileName: "NDA-Kementan.pdf", documentId: "doc-123", expectedRevision: 5 },
      "qa-admin",
    );
    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: "document.index.single_file_verify_requested" }),
    });
    expect(authorizeDocumentAction).toHaveBeenCalledWith("nda-pks", "read");
  });
  it("denies malformed / unexpected properties before touching provider", async () => {
    expect((await POST(request({ ...payload, file_name: "../outside.pdf" }))).status).toBe(400);
    expect((await POST(request({ ...payload, other_key: "danger" }))).status).toBe(400);
    expect(verifyRegisteredDocumentFile).not.toHaveBeenCalled();
  });
  it("refuses cross-site requests", async () => {
    expect((await POST(request(payload, "https://attacker.invalid"))).status).toBe(403);
    expect(verifyRegisteredDocumentFile).not.toHaveBeenCalled();
  });
  it("denies insufficient metadata grants", async () => {
    vi.mocked(requireServerPermission).mockImplementation(async permission =>
      permission === "stakeholders:read" ? { ok: false, status: 403 } : { ok: true, actor });
    expect((await POST(request())).status).toBe(403);
    expect(verifyRegisteredDocumentFile).not.toHaveBeenCalled();
  });
  it("never verifies if preflight audit is unavailable", async () => {
    vi.mocked(prisma.auditLog.create).mockRejectedValue(new Error("audit database unreachable"));
    expect((await POST(request())).status).toBe(503);
    expect(verifyRegisteredDocumentFile).not.toHaveBeenCalled();
  });
});
