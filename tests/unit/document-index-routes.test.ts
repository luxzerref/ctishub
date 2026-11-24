import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/auth/authorization", () => ({ requireServerPermission: vi.fn() }));
vi.mock("@/modules/documents/nextcloud", () => ({
  listDocumentsFromNextcloud: vi.fn(),
  NextcloudError: class NextcloudError extends Error {
    constructor(readonly code: string) { super(code); }
  },
}));
vi.mock("@/modules/documents/registry", () => ({ listManagedDocuments: vi.fn() }));
vi.mock("@/modules/documents/index", () => ({
  listIndexedDocuments: vi.fn(),
  synchronizeDocumentFolder: vi.fn(),
  DocumentIndexError: class DocumentIndexError extends Error {
    constructor(readonly code: string) { super(code); }
  },
}));
vi.mock("@/lib/prisma", () => ({ prisma: { auditLog: { create: vi.fn() } } }));

import { GET } from "@/app/api/v1/documents/nextcloud/route";
import { POST } from "@/app/api/v1/documents/nextcloud/sync/route";
import { requireServerPermission } from "@/modules/auth/authorization";
import { listDocumentsFromNextcloud } from "@/modules/documents/nextcloud";
import { listManagedDocuments } from "@/modules/documents/registry";
import { listIndexedDocuments, synchronizeDocumentFolder, DocumentIndexError } from "@/modules/documents/index";
import { prisma } from "@/lib/prisma";

const actor = { id: "qa", email: "qa@example.invalid", fullName: "QA", permissions: new Set<string>() };
const browse = new Request("http://localhost:3002/api/v1/documents/nextcloud?folder=nda-pks");
const sync = new Request("http://localhost:3002/api/v1/documents/nextcloud/sync?folder=nda-pks", {
  method: "POST",
  headers: { Origin: "http://localhost:3002", "Sec-Fetch-Site": "same-origin" },
});
describe("DB-first inventory route and independent sync", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("CTIS_DOCUMENT_REGISTRY_ENABLED", "true");
    vi.stubEnv("CTIS_DOCUMENT_INDEX_ENABLED", "true");
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor });
    vi.mocked(prisma.auditLog.create).mockResolvedValue({} as never);
    vi.mocked(listIndexedDocuments).mockResolvedValue({
      files: [], metadata_enabled: true, status: "error",
      last_synced_at: "2026-11-24T00:00:00.000Z", last_error_code: "PROVIDER_ERROR",
    });
    vi.mocked(synchronizeDocumentFolder).mockResolvedValue({
      count: 3, synced_at: "2026-11-24T01:00:00.000Z", skipped: false,
    });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("reads the database even when provider sync last failed", async () => {
    const response = await GET(browse);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      data: { source: "postgresql_index",
        index: { status: "error", last_error_code: "PROVIDER_ERROR" } },
    });
    expect(listIndexedDocuments).toHaveBeenCalledWith("nda-pks", true);
    expect(listDocumentsFromNextcloud).not.toHaveBeenCalled();
    expect(listManagedDocuments).not.toHaveBeenCalled();
  });
  it("never shows sensitive links to nonadmin file readers", async () => {
    vi.mocked(requireServerPermission).mockImplementation(async grant =>
      grant === "administration:manage-master-data"
        ? { ok: false, status: 403 } : { ok: true, actor },
    );
    await GET(browse);
    expect(listIndexedDocuments).toHaveBeenCalledWith("nda-pks", false);
  });
  it("sync is opt-in and requires same-origin plus admin grants", async () => {
    vi.stubEnv("CTIS_DOCUMENT_INDEX_ENABLED", "false");
    expect((await POST(sync)).status).toBe(503);
    vi.stubEnv("CTIS_DOCUMENT_INDEX_ENABLED", "true");
    const rogue = new Request(sync.url, {
      method: "POST", headers: { Origin: "https://attacker.invalid" },
    });
    expect((await POST(rogue)).status).toBe(403);
    vi.mocked(requireServerPermission).mockImplementation(async grant =>
      grant === "administration:manage-master-data"
        ? { ok: false, status: 403 } : { ok: true, actor },
    );
    expect((await POST(sync)).status).toBe(403);
    expect(synchronizeDocumentFolder).not.toHaveBeenCalled();
  });
  it("synchronizes an approved category with audit, separately from GET", async () => {
    const response = await POST(sync);
    expect(response.status).toBe(200);
    expect(synchronizeDocumentFolder).toHaveBeenCalledWith("nda-pks", "qa");
    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: "document.index.sync.requested" }),
    });
  });
  it("does not overwrite index when the Nextcloud list was truncated", async () => {
    vi.mocked(synchronizeDocumentFolder).mockRejectedValue(
      new DocumentIndexError("INCOMPLETE_LISTING"));
    const response = await POST(sync);
    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe("INCOMPLETE_LISTING");
  });
});
