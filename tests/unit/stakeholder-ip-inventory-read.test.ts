import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: { stakeholderIpAsset: { findMany: vi.fn() } },
}));

import { prisma } from "@/lib/prisma";
import { listStakeholderIpInventory } from "@/modules/infrastructure/stakeholder-ip-assets";

const now = new Date("2026-11-24T10:00:00.000Z");
const rows = [
  {
    id: "asset-1", ipCidr: "192.0.2.1", label: "Gateway QA",
    domainName: null, environment: "QA",
    stakeholder: { id: "sh-1", code: "SH0001", name: "Kementan", legalName: "Kementerian Pertanian" },
    requests: [{ status: "approved", validUntil: new Date("2026-12-24T00:00:00Z") }],
  },
  {
    id: "asset-2", ipCidr: "2001:db8::1", label: "VPN QA",
    domainName: null, environment: null,
    stakeholder: { id: "sh-2", code: "SH0002", name: "Kemenkeu", legalName: "Kementerian Keuangan" },
    requests: [{ status: "pending", validUntil: null }],
  },
];

describe("Aggregate stakeholder IP inventory", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.stakeholderIpAsset.findMany).mockResolvedValue(rows as never);
  });

  it("joins each IP to its registered stakeholder; does not query Nextcloud", async () => {
    const result = await listStakeholderIpInventory(10, undefined, now);
    expect(result.data).toMatchObject([
      { ip_cidr: "192.0.2.1", whitelist_status: "approved",
        stakeholder: { name: "Kementan", code: "SH0001" } },
      { ip_cidr: "2001:db8::1", whitelist_status: "pending",
        stakeholder: { name: "Kemenkeu", code: "SH0002" } },
    ]);
    expect(result.next_cursor).toBeNull();
    expect(prisma.stakeholderIpAsset.findMany).toHaveBeenCalledWith({
      where: { stakeholder: { is: { archivedAt: null } } },
      orderBy: { id: "asc" },
      take: 11,
      select: expect.objectContaining({
        stakeholder: expect.any(Object),
        requests: expect.objectContaining({ take: 1 }),
      }),
    });
  });

  it("has cursor pagination without duplicate index tables", async () => {
    const result = await listStakeholderIpInventory(1, undefined, now);
    expect(result.data).toHaveLength(1);
    expect(result.next_cursor).toBe("asset-1");
    await listStakeholderIpInventory(1, "asset-1", now);
    expect(prisma.stakeholderIpAsset.findMany).toHaveBeenLastCalledWith(expect.objectContaining({
      where: {
        stakeholder: { is: { archivedAt: null } },
        id: { gt: "asset-1" },
      },
    }));
  });
});
