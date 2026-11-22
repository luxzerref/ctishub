import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/auth/authorization", () => ({ requireServerPermission: vi.fn() }));
vi.mock("@/modules/documents/registry", () => ({ saveDocumentRegistration: vi.fn() }));

import { POST } from "@/app/api/v1/documents/registry/route";
import { requireServerPermission } from "@/modules/auth/authorization";
import { saveDocumentRegistration } from "@/modules/documents/registry";

const actor = { id: "qa", email: "qa@example.invalid", fullName: "QA", permissions: new Set<string>() };
const input = {
  folder_key: "sop", file_name: "SOP-DUMMY.pdf",
  title: "SOP Dummy", reference_number: null, document_date: null,
  classification: null, notes: null,
  stakeholder_ids: [], activity_ids: [], expected_revision: null,
};
const endpoint = "http://localhost:3002/api/v1/documents/registry";
function makeRequest(origin = "http://localhost:3002", body: unknown = input) {
  return new Request(endpoint, {
    method: "POST",
    headers: {
      Origin: origin, "Sec-Fetch-Site": "same-origin",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
}
describe("Nextcloud document registry write API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("CTIS_DOCUMENT_REGISTRY_ENABLED", "true");
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor });
    vi.mocked(saveDocumentRegistration).mockResolvedValue({
      id: "doc-test", revision: 1, created: true,
    });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("disables changes unless QA registry flag is enabled", async () => {
    vi.stubEnv("CTIS_DOCUMENT_REGISTRY_ENABLED", "false");
    expect((await POST(makeRequest())).status).toBe(503);
    expect(saveDocumentRegistration).not.toHaveBeenCalled();
  });
  it("requires documents access and management permissions", async () => {
    vi.mocked(requireServerPermission)
      .mockResolvedValueOnce({ ok: true, actor })
      .mockResolvedValueOnce({ ok: false, status: 403 });
    expect((await POST(makeRequest())).status).toBe(403);
    expect(saveDocumentRegistration).not.toHaveBeenCalled();
  });
  it("rejects cross-origin and path traversal", async () => {
    expect((await POST(makeRequest("https://attacker.example"))).status).toBe(403);
    expect((await POST(makeRequest(undefined, { ...input, file_name: "../bad.pdf" }))).status).toBe(400);
    expect(saveDocumentRegistration).not.toHaveBeenCalled();
  });
  it("checks category write and separate lookup grants", async () => {
    const response = await POST(makeRequest());
    expect(response.status).toBe(201);
    expect(requireServerPermission).toHaveBeenNthCalledWith(3, "administration:read");
    expect(requireServerPermission).toHaveBeenNthCalledWith(4, "stakeholders:read");
    expect(requireServerPermission).toHaveBeenNthCalledWith(5, "activities:read");
    expect(saveDocumentRegistration).toHaveBeenCalledWith(
      expect.objectContaining({ folderKey: "sop", fileName: "SOP-DUMMY.pdf" }),
      "qa",
    );
  });
});
