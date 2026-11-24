import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/auth/authorization", () => ({
  requireServerPermission: vi.fn(),
}));
vi.mock("@/modules/documents/detail-read", () => ({
  getDocumentDetailFromDatabase: vi.fn(),
}));

import { GET } from "@/app/api/v1/documents/profile/route";
import { requireServerPermission } from "@/modules/auth/authorization";
import { getDocumentDetailFromDatabase } from "@/modules/documents/detail-read";

const actor = {
  id: "qa-admin", email: "qa@example.invalid", fullName: "QA",
  permissions: new Set<string>(),
};
const request = new Request(
  "http://localhost:3002/api/v1/documents/profile?folder=nda-pks&file=NDA-Kementan.pdf",
);
describe("PostgreSQL-only document profile metadata API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("CTIS_DOCUMENT_REGISTRY_ENABLED", "true");
    vi.stubEnv("CTIS_DOCUMENT_INDEX_ENABLED", "true");
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor });
    vi.mocked(getDocumentDetailFromDatabase).mockResolvedValue({
      name: "NDA-Kementan.pdf", kind: "file", size: 123,
      mimeType: "application/pdf", fileId: "123", etag: '"a"',
      modifiedAt: null, registry_status: "linked",
      registry: {
        id: "doc-1", title: "NDA Kementan", reference_number: "PERJ.641",
        document_date: "2023-09-27", classification: null, notes: null,
        revision: 2, stakeholders: [{ id: "sh6", name: "Kementan", code: "SH0006" }],
        activities: [],
      },
    });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("returns metadata directly from PostgreSQL without reading folder contents", async () => {
    const response = await GET(request);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      data: {
        source: "postgresql",
        metadata_enabled: true,
        file: { registry: { reference_number: "PERJ.641" } },
      },
    });
    expect(getDocumentDetailFromDatabase).toHaveBeenCalledWith("nda-pks", "NDA-Kementan.pdf", {
      includeMetadata: true, useIndex: true,
    });
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  });
  it("does not expose private metadata without cross-module administrative rights", async () => {
    vi.mocked(requireServerPermission).mockImplementation(async permission =>
      permission === "administration:manage-master-data"
        ? { ok: false, status: 403 }
        : { ok: true, actor },
    );
    expect((await GET(request)).status).toBe(200);
    expect(getDocumentDetailFromDatabase).toHaveBeenCalledWith("nda-pks", "NDA-Kementan.pdf", {
      includeMetadata: false, useIndex: true,
    });
  });
  it("denies the entire profile when category permission is missing", async () => {
    vi.mocked(requireServerPermission).mockImplementation(async permission =>
      permission === "stakeholder-nda:read"
        ? { ok: false, status: 403 }
        : { ok: true, actor },
    );
    expect((await GET(request)).status).toBe(403);
    expect(getDocumentDetailFromDatabase).not.toHaveBeenCalled();
  });
  it("denies traversal and a missing database entry without falling back to WebDAV", async () => {
    const bad = new Request(
      "http://localhost:3002/api/v1/documents/profile?folder=nda-pks&file=..%2Fprivate.pdf",
    );
    expect((await GET(bad)).status).toBe(400);
    vi.mocked(getDocumentDetailFromDatabase).mockResolvedValue(null);
    expect((await GET(request)).status).toBe(404);
  });
});
