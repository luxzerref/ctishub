import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/auth/authorization", () => ({ requireServerPermission: vi.fn() }));
vi.mock("@/modules/documents/nextcloud", () => ({
  listDocumentsFromNextcloud: vi.fn(),
  NextcloudError: class NextcloudError extends Error {
    constructor(readonly code: string) { super(code); }
  },
}));

import { GET } from "@/app/api/v1/documents/nextcloud/route";
import { requireServerPermission } from "@/modules/auth/authorization";
import { listDocumentsFromNextcloud } from "@/modules/documents/nextcloud";

const actor = { id: "qa", email: "qa@example.invalid", fullName: "QA", permissions: new Set<string>() };

describe("Nextcloud documents read-only route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("CTIS_DOCUMENT_REGISTRY_ENABLED", "false");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("rejects users without document permission before touching the provider", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: false, status: 403 });
    const res = await GET(new Request("http://localhost/api/v1/documents/nextcloud?folder=sop"));
    expect(res.status).toBe(403);
    expect(listDocumentsFromNextcloud).not.toHaveBeenCalled();
  });
  it("rejects unknown folders without any WebDAV call", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor });
    const res = await GET(new Request("http://localhost/api/v1/documents/nextcloud?folder=../../private"));
    expect(res.status).toBe(400);
    expect(listDocumentsFromNextcloud).not.toHaveBeenCalled();
  });
  it("requires additional NDA permission", async () => {
    vi.mocked(requireServerPermission)
      .mockResolvedValueOnce({ ok: true, actor })
      .mockResolvedValueOnce({ ok: false, status: 403 });
    const res = await GET(new Request("http://localhost/api/v1/documents/nextcloud?folder=nda-pks"));
    expect(res.status).toBe(403);
    expect(requireServerPermission).toHaveBeenNthCalledWith(2, "stakeholder-nda:read");
    expect(listDocumentsFromNextcloud).not.toHaveBeenCalled();
  });
  it("lists internal folder only with additional administration permission", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor });
    vi.mocked(listDocumentsFromNextcloud).mockResolvedValue([]);
    const res = await GET(new Request("http://localhost/api/v1/documents/nextcloud?folder=sop"));
    expect(res.status).toBe(200);
    expect(requireServerPermission).toHaveBeenNthCalledWith(2, "administration:read");
    expect(await res.json()).toMatchObject({ data: { files: [] } });
  });
});
