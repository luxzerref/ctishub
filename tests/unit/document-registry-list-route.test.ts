import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/auth/authorization", () => ({ requireServerPermission: vi.fn() }));
vi.mock("@/modules/documents/nextcloud", () => ({
  listDocumentsFromNextcloud: vi.fn(),
  NextcloudError: class NextcloudError extends Error {
    constructor(readonly code: string) { super(code); }
  },
}));
vi.mock("@/modules/documents/registry", () => ({
  listManagedDocuments: vi.fn(),
}));

import { GET } from "@/app/api/v1/documents/nextcloud/route";
import { requireServerPermission } from "@/modules/auth/authorization";
import { listDocumentsFromNextcloud } from "@/modules/documents/nextcloud";
import { listManagedDocuments } from "@/modules/documents/registry";

const actor = { id: "qa", email: "qa@example.invalid", fullName: "QA", permissions: new Set<string>() };
const req = new Request("http://localhost:3002/api/v1/documents/nextcloud?folder=sop");

describe("Nextcloud registry listing visibility", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("CTIS_DOCUMENT_REGISTRY_ENABLED", "true");
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor });
    vi.mocked(listManagedDocuments).mockResolvedValue([]);
    vi.mocked(listDocumentsFromNextcloud).mockResolvedValue([]);
  });
  afterEach(() => vi.unstubAllEnvs());

  it("shows registry only when all cross-module grants are present", async () => {
    const response = await GET(req);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ data: { metadata_enabled: true } });
    expect(listManagedDocuments).toHaveBeenCalledWith("sop");
    expect(listDocumentsFromNextcloud).not.toHaveBeenCalled();
  });
  it("serves normal file list without sensitive metadata to users lacking admin access", async () => {
    vi.mocked(requireServerPermission)
      .mockResolvedValueOnce({ ok: true, actor })  // documents
      .mockResolvedValueOnce({ ok: true, actor })  // internal category
      .mockResolvedValueOnce({ ok: false, status: 403 }); // document manager
    const response = await GET(req);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ data: { metadata_enabled: false } });
    expect(listManagedDocuments).not.toHaveBeenCalled();
    expect(listDocumentsFromNextcloud).toHaveBeenCalledWith("sop");
  });
});
