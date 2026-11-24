import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: { $transaction: vi.fn() },
}));

import { prisma } from "@/lib/prisma";
import {
  createStakeholderIpAsset,
  parseIpAssetInput,
} from "@/modules/stakeholders/domain-mutations";

const transaction = {
  stakeholder: { findFirst: vi.fn() },
  stakeholderIpAsset: { create: vi.fn() },
  stakeholderWhitelistRequest: { create: vi.fn() },
  auditLog: { create: vi.fn() },
  stakeholderActivity: { create: vi.fn() },
};

describe("Reusable whitelist create within bulk transaction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    transaction.stakeholder.findFirst.mockResolvedValue({ id: "sh-1" });
    transaction.stakeholderIpAsset.create.mockResolvedValue({ id: "asset-1" });
    transaction.stakeholderWhitelistRequest.create.mockResolvedValue({ id: "request-1" });
    transaction.auditLog.create.mockResolvedValue({ id: "audit-1" });
    transaction.stakeholderActivity.create.mockResolvedValue({ id: "event-1" });
  });

  it("does not start a nested transaction and never marks an imported IP approved", async () => {
    const input = parseIpAssetInput({
      ip_cidr: "192.0.2.55", label: "QA Test", purpose: "Pengajuan whitelist QA",
    });
    const result = await createStakeholderIpAsset("sh-1", input, "admin-1", transaction as never);
    expect(result).toBe("asset-1");
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(transaction.stakeholderIpAsset.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        stakeholderId: "sh-1", ipCidr: "192.0.2.55",
      }),
      select: { id: true },
    });
    expect(transaction.stakeholderWhitelistRequest.create).toHaveBeenCalledWith({
      data: { ipAssetId: "asset-1", purpose: "Pengajuan whitelist QA" },
      select: { id: true },
    });
    expect(transaction.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: "stakeholder.ip_asset.created",
        entityId: "asset-1",
      }),
    });
    expect(transaction.stakeholderActivity.create).toHaveBeenCalledOnce();
  });
});
