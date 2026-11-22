import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/auth/authorization", () => ({ requireServerPermission: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { auditLog: { create: vi.fn() } },
}));
vi.mock("@/modules/documents/nextcloud-upload", () => ({
  uploadDocumentToNextcloud: vi.fn(),
  UploadProviderError: class UploadProviderError extends Error {
    constructor(readonly code: string) { super(code); }
  },
}));

import { POST } from "@/app/api/v1/documents/nextcloud/upload/route";
import { requireServerPermission } from "@/modules/auth/authorization";
import { uploadDocumentToNextcloud, UploadProviderError } from "@/modules/documents/nextcloud-upload";
import { prisma } from "@/lib/prisma";

const actor = { id: "test-admin", email: "admin@example.invalid", fullName: "QA", permissions: new Set<string>() };
const pdf = new TextEncoder().encode("%PDF-1.7\n%QA dummy only\n");
const endpoint = "http://localhost:3002/api/v1/documents/nextcloud/upload?folder=sop";

function post(headers?: Record<string, string>, body = pdf): Request {
  return new Request(endpoint, {
    method: "POST",
    headers: {
      Origin: "http://localhost:3002",
      "Sec-Fetch-Site": "same-origin",
      "Content-Type": "application/pdf",
      "X-CTIS-Filename": encodeURIComponent("SOP-Test.pdf"),
      ...headers,
    },
    body,
  });
}

describe("Nextcloud upload API and audit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("CTIS_NEXTCLOUD_UPLOAD_ENABLED", "true");
    vi.stubEnv("CTIS_DOCUMENT_REGISTRY_ENABLED", "false");
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor });
    vi.mocked(prisma.auditLog.create).mockResolvedValue({ id: "audit1" } as never);
    vi.mocked(uploadDocumentToNextcloud).mockResolvedValue({
      filename: "SOP-Test.pdf", size: pdf.byteLength,
    });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("stays disabled unless explicitly enabled on server", async () => {
    vi.stubEnv("CTIS_NEXTCLOUD_UPLOAD_ENABLED", "false");
    const response = await POST(post());
    expect(response.status).toBe(503);
    expect(uploadDocumentToNextcloud).not.toHaveBeenCalled();
  });

  it("denies users with only documents:read, before reading the file", async () => {
    vi.mocked(requireServerPermission)
      .mockResolvedValueOnce({ ok: true, actor })
      .mockResolvedValueOnce({ ok: false, status: 403 });
    const response = await POST(post());
    expect(response.status).toBe(403);
    expect(uploadDocumentToNextcloud).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it("rejects a cross-origin upload before parsing or auditing", async () => {
    const response = await POST(post({ Origin: "https://evil.example" }));
    expect(response.status).toBe(403);
    expect(uploadDocumentToNextcloud).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it("rejects an unsupported extension before auditing or uploading", async () => {
    const response = await POST(post({ "X-CTIS-Filename": "payload.exe" }));
    expect(response.status).toBe(415);
    expect(uploadDocumentToNextcloud).not.toHaveBeenCalled();
  });

  it("uploads with correct scoped permission and two audit records", async () => {
    const response = await POST(post());
    expect(response.status).toBe(201);
    expect(requireServerPermission).toHaveBeenNthCalledWith(3, "administration:read");
    expect(uploadDocumentToNextcloud).toHaveBeenCalledWith(
      "sop", "SOP-Test.pdf", expect.any(Uint8Array),
    );
    expect(prisma.auditLog.create).toHaveBeenCalledTimes(2);
    expect(vi.mocked(prisma.auditLog.create).mock.calls[0][0].data).toMatchObject({
      actorId: "test-admin", action: "document.upload.requested",
    });
    expect(vi.mocked(prisma.auditLog.create).mock.calls[1][0].data).toMatchObject({
      actorId: "test-admin", action: "document.upload.completed",
    });
  });

  it("reports filename conflict without overwriting, logging a failure", async () => {
    vi.mocked(uploadDocumentToNextcloud).mockRejectedValue(
      new UploadProviderError("FILE_EXISTS"),
    );
    const response = await POST(post());
    expect(response.status).toBe(409);
    expect(prisma.auditLog.create).toHaveBeenCalledTimes(2);
    expect(vi.mocked(prisma.auditLog.create).mock.calls[1][0].data).toMatchObject({
      action: "document.upload.failed",
    });
  });
});
