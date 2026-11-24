import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/auth/authorization", () => ({ requireServerPermission: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: vi.fn() } }));
vi.mock("@/modules/stakeholders/domain-mutations", () => ({
  createStakeholderIpAsset: vi.fn(),
  parseIpAssetInput: vi.fn(),
  StakeholderDomainMutationError: class StakeholderDomainMutationError extends Error {
    constructor(readonly status: number, readonly code: string, readonly field?: string) {
      super(code);
    }
  },
}));

import { POST } from "@/app/api/v1/stakeholders/[id]/ip-assets/import/route";
import { requireServerPermission } from "@/modules/auth/authorization";
import { prisma } from "@/lib/prisma";
import {
  createStakeholderIpAsset, parseIpAssetInput,
} from "@/modules/stakeholders/domain-mutations";

const url = "http://localhost:3002/api/v1/stakeholders/sh-1/ip-assets/import";
const context = { params: Promise.resolve({ id: "sh-1" }) };
const tx = { stakeholder: { findFirst: vi.fn() } };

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

describe("Atomic stakeholder whitelist CSV import API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireServerPermission).mockResolvedValue({
      ok: true, actor: { id: "qa-admin" },
    } as never);
    tx.stakeholder.findFirst.mockResolvedValue({ id: "sh-1" });
    vi.mocked(prisma.$transaction).mockImplementation(async fn =>
      (fn as unknown as (transaction: typeof tx) => Promise<unknown>)(tx) as never);
    vi.mocked(parseIpAssetInput).mockImplementation(value => {
      const item = value as Record<string, string>;
      return { ipCidr: item.ip_cidr, label: item.label, purpose: item.purpose ?? null };
    });
    vi.mocked(createStakeholderIpAsset).mockResolvedValue("asset-1");
  });

  it("requires IP create and stakeholder read grants", async () => {
    vi.mocked(requireServerPermission).mockResolvedValueOnce({ ok: false, status: 403 } as never);
    expect((await POST(request([{ ip_cidr: "192.0.2.1" }]), context)).status).toBe(403);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("rejects cross-origin requests, fake approval statuses and duplicate IPs", async () => {
    expect((await POST(request([{ ip_cidr: "192.0.2.1" }], "https://invalid.example"), context)).status).toBe(403);
    expect((await POST(request([{ ip_cidr: "192.0.2.1", status: "approved" }]), context)).status).toBe(400);
    expect((await POST(request([
      { ip_cidr: "192.0.2.1" }, { ip_cidr: "192.0.2.1" },
    ]), context)).status).toBe(409);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("creates each IP using existing mutation under a single transaction", async () => {
    const response = await POST(request([
      { ip_cidr: "192.0.2.1" }, { ip_cidr: "192.0.2.2", label: "Host 2" },
    ]), context);
    expect(response.status).toBe(201);
    expect((await response.json()).data.imported).toBe(2);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.stakeholder.findFirst).toHaveBeenCalledWith({
      where: { id: "sh-1", archivedAt: null }, select: { id: true },
    });
    expect(createStakeholderIpAsset).toHaveBeenNthCalledWith(1,
      "sh-1", { ipCidr: "192.0.2.1", label: "IP 192.0.2.1", purpose: null },
      "qa-admin", tx);
    expect(createStakeholderIpAsset).toHaveBeenNthCalledWith(2,
      "sh-1", { ipCidr: "192.0.2.2", label: "Host 2", purpose: null },
      "qa-admin", tx);
  });

  it("refuses an archived stakeholder before writing asset rows", async () => {
    tx.stakeholder.findFirst.mockResolvedValue(null);
    expect((await POST(request([{ ip_cidr: "192.0.2.1" }]), context)).status).toBe(404);
    expect(createStakeholderIpAsset).not.toHaveBeenCalled();
  });
});
