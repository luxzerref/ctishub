import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/auth/authorization", () => ({ requireServerPermission: vi.fn() }));
vi.mock("@/modules/documents/stakeholder-documents", () => ({
  getStakeholderLinkedDocuments: vi.fn(),
}));

import { GET } from "@/app/api/v1/stakeholders/[id]/documents/route";
import { requireServerPermission } from "@/modules/auth/authorization";
import { getStakeholderLinkedDocuments } from "@/modules/documents/stakeholder-documents";

const actor = { id: "qa", email: "qa@example.invalid", fullName: "QA", permissions: new Set<string>() };
const ctx = { params: Promise.resolve({ id: "stakeholder-1" }) };
const req = new Request("http://localhost:3002/api/v1/stakeholders/stakeholder-1/documents");

describe("Linked documents visibility in stakeholder profile", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("CTIS_DOCUMENT_REGISTRY_ENABLED", "true");
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor });
    vi.mocked(getStakeholderLinkedDocuments).mockResolvedValue([]);
  });
  afterEach(() => vi.unstubAllEnvs());

  it("hides document relations when the registry is disabled", async () => {
    vi.stubEnv("CTIS_DOCUMENT_REGISTRY_ENABLED", "false");
    expect((await GET(req, ctx)).status).toBe(503);
    expect(getStakeholderLinkedDocuments).not.toHaveBeenCalled();
  });
  it("requires cross-module admin permissions", async () => {
    vi.mocked(requireServerPermission).mockImplementation(async code =>
      code === "administration:manage-master-data"
        ? { ok: false, status: 403 } : { ok: true, actor },
    );
    expect((await GET(req, ctx)).status).toBe(403);
    expect(getStakeholderLinkedDocuments).not.toHaveBeenCalled();
  });
  it("only includes folders allowed by the NDA and administration grants", async () => {
    vi.mocked(requireServerPermission).mockImplementation(async code =>
      code === "stakeholder-nda:read" || code === "administration:read"
        ? { ok: false, status: 403 } : { ok: true, actor },
    );
    const response = await GET(req, ctx);
    expect(response.status).toBe(200);
    const [, folders] = vi.mocked(getStakeholderLinkedDocuments).mock.calls[0];
    expect(folders).not.toContain("nda-pks");
    expect(folders).not.toContain("sop");
    expect(folders).toContain("form-registrasi");
  });
  it("queries exactly this stakeholder and not a free-text name", async () => {
    expect((await GET(req, ctx)).status).toBe(200);
    expect(getStakeholderLinkedDocuments).toHaveBeenCalledWith("stakeholder-1",
      expect.arrayContaining(["nda-pks", "sop"]));
  });
});
