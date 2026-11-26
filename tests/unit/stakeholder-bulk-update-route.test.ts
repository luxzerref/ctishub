import { beforeEach, describe, expect, it, vi } from "vitest";

// Route-level unit tests must never open a real Prisma connection.
// The shared HTTP error helper imports domain-mutations transitively.
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/modules/auth/authorization", () => ({ requireServerPermission: vi.fn() }));
vi.mock("@/modules/stakeholders/bulk-update", () => ({
  BULK_UPDATE_MAX_BYTES: 2 * 1024 * 1024,
  exportStakeholdersForBulkUpdate: vi.fn(),
  prepareStakeholderBulkUpdate: vi.fn(),
  applyStakeholderBulkUpdate: vi.fn(),
  BulkUpdateError: class BulkUpdateError extends Error {
    constructor(readonly status: number, readonly code: string) { super(code); }
  },
}));

import { GET, POST } from "@/app/api/v1/stakeholders/bulk-update/route";
import { requireServerPermission } from "@/modules/auth/authorization";
import {
  exportStakeholdersForBulkUpdate, prepareStakeholderBulkUpdate, applyStakeholderBulkUpdate,
} from "@/modules/stakeholders/bulk-update";

const url = "http://localhost:3002/api/v1/stakeholders/bulk-update";
const actor = { id: "qa-stakeholder-editor" };

describe("Protected update-only stakeholder XLSX API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: true, actor } as never);
    vi.mocked(exportStakeholdersForBulkUpdate).mockResolvedValue(Buffer.from("xlsx-test"));
    vi.mocked(prepareStakeholderBulkUpdate).mockResolvedValue({
      preview: { rows: [], changed: 1, unchanged: 0, invalid: 0, file_hash: "file-sha" },
      updates: [{ id: "stakeholder-1", version: 2, input: { sectorSupervisorCode: "D41" } }],
    });
    vi.mocked(applyStakeholderBulkUpdate).mockResolvedValue(1);
  });

  it("does not expose the full directory unless read, update and import grants exist", async () => {
    vi.mocked(requireServerPermission)
      .mockResolvedValueOnce({ ok: true, actor } as never)
      .mockResolvedValueOnce({ ok: false, status: 403 } as never);
    expect((await GET(new Request(url))).status).toBe(403);
    expect(exportStakeholdersForBulkUpdate).not.toHaveBeenCalled();
  });

  it("exports current data only, with a private XLSX download", async () => {
    const response = await GET(new Request(url + "?page=1"));
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("spreadsheetml.sheet");
    expect(response.headers.get("Cache-Control")).toContain("private");
    expect(exportStakeholdersForBulkUpdate).toHaveBeenCalledWith(1);
    expect((await GET(new Request(url + "?page=0"))).status).toBe(400);
  });

  it("rejects cross-origin uploads before touching database import logic", async () => {
    const result = await POST(new Request(url, {
      method: "POST", headers: { Origin: "https://attacker.invalid", "Sec-Fetch-Site": "cross-site" },
    }));
    expect(result.status).toBe(403);
    expect(prepareStakeholderBulkUpdate).not.toHaveBeenCalled();
  });

  it("requires preview hash matching before any write", async () => {
    const form = new FormData();
    form.set("file", new Blob(["test-xlsx"]), "list.xlsx");
    form.set("dry_run", "false");
    form.set("preview_hash", "incorrect-hash");
    const result = await POST(new Request(url, {
      method: "POST", headers: { Origin: "http://localhost:3002" }, body: form,
    }));
    expect(result.status).toBe(409);
    expect(applyStakeholderBulkUpdate).not.toHaveBeenCalled();
  });

  it("runs preview without changes, then applies only approved update rows", async () => {
    const form = new FormData();
    form.set("file", new Blob(["test-xlsx"]), "list.xlsx");
    form.set("dry_run", "true");
    const preview = await POST(new Request(url, {
      method: "POST", headers: { Origin: "http://localhost:3002" }, body: form,
    }));
    expect(preview.status).toBe(200);
    expect(applyStakeholderBulkUpdate).not.toHaveBeenCalled();
    form.set("dry_run", "false");
    form.set("preview_hash", "file-sha");
    const done = await POST(new Request(url, {
      method: "POST", headers: { Origin: "http://localhost:3002" }, body: form,
    }));
    expect(done.status).toBe(200);
    expect((await done.json()).data.updated).toBe(1);
    expect(applyStakeholderBulkUpdate).toHaveBeenCalledTimes(1);
  });
});
