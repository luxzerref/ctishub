import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: { $transaction: vi.fn() },
}));
vi.mock("@/modules/auth/authorization", () => ({
  requireServerPermission: vi.fn(),
}));
vi.mock("@/modules/infrastructure/vm-assets/mutations", () => ({
  createVmAsset: vi.fn(),
}));

import { prisma } from "@/lib/prisma";
import { requireServerPermission } from "@/modules/auth/authorization";
import { createVmAsset } from "@/modules/infrastructure/vm-assets/mutations";
import { POST } from "@/app/api/v1/infrastructure/vm-assets/import/route";

const url = "http://localhost:3002/api/v1/infrastructure/vm-assets/import";
function request(rows: unknown[], origin = "http://localhost:3002") {
  return new Request(url, {
    method: "POST",
    headers: {
      Origin: origin,
      "Sec-Fetch-Site": origin === "http://localhost:3002" ? "same-origin" : "cross-site",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ rows }),
  });
}

describe("VM CSV import API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireServerPermission).mockResolvedValue({
      ok: true,
      actor: { id: "qa-admin", permissions: new Set() },
    } as never);
    vi.mocked(prisma.$transaction).mockImplementation(async fn =>
      (fn as unknown as (tx: object) => Promise<unknown>)({}) as never);
    vi.mocked(createVmAsset).mockResolvedValue("vm-new");
  });

  it("requires creation permission and a same-origin POST", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: false, status: 403 } as never);
    expect((await POST(request([{ asset_code: "VM-1", name: "Demo" }]))).status).toBe(403);
    vi.mocked(requireServerPermission).mockResolvedValue({
      ok: true, actor: { id: "qa-admin" },
    } as never);
    expect((await POST(request([{ asset_code: "VM-1", name: "Demo" }], "https://other.invalid"))).status).toBe(403);
    expect(createVmAsset).not.toHaveBeenCalled();
  });

  it("imports validated rows within one Prisma transaction", async () => {
    const result = await POST(request([{ asset_code: "QA-VM-1", name: "Demo VM", status: "running" }]));
    expect(result.status).toBe(201);
    expect((await result.json()).data.imported).toBe(1);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(createVmAsset).toHaveBeenCalledWith({
      assetCode: "QA-VM-1", name: "Demo VM", status: "running",
    }, "qa-admin", undefined, expect.anything());
  });

  it("resolves a historical VM environment alias before creation", async () => {
    const tx = { referenceOption: { findMany: vi.fn().mockResolvedValue([
      { category: "vm_environment", code: "PROD", label: "Production", importAlias: "PRODUCTION", importAliases: [{ alias: "LIVE" }] },
    ]) } };
    vi.mocked(prisma.$transaction).mockImplementation(async fn =>
      (fn as unknown as (tx: object) => Promise<unknown>)(tx) as never);
    const result = await POST(request([{ asset_code: "QA-VM-2", name: "Demo VM", environment: "live" }]));
    expect(result.status).toBe(201);
    expect(createVmAsset).toHaveBeenCalledWith(expect.objectContaining({ environment: "PROD" }), "qa-admin", undefined, tx);
  });

  it("rejects duplicate or secret columns before persisting anything", async () => {
    expect((await POST(request([
      { asset_code: "QA-1", name: "One" },
      { asset_code: "qa-1", name: "Two" },
    ]))).status).toBe(400);
    expect((await POST(request([
      { asset_code: "QA-2", name: "Secret", password: "never" },
    ]))).status).toBe(400);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(createVmAsset).not.toHaveBeenCalled();
  });
});
