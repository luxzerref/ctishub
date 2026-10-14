import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/auth/authorization", () => ({ requireServerPermission: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/modules/stakeholders/domain-mutations", () => ({
  createStakeholderIpAsset: vi.fn(),
  createStakeholderMilestone: vi.fn(),
  createStakeholderNda: vi.fn(),
  parseIpAssetInput: vi.fn(),
  parseMilestoneInput: vi.fn(),
  parseNdaInput: vi.fn(),
  updateStakeholderIpAsset: vi.fn(),
  updateStakeholderMilestone: vi.fn(),
  updateStakeholderNda: vi.fn(),
  StakeholderDomainMutationError: class StakeholderDomainMutationError extends Error {},
}));

import { POST as createNda } from "@/app/api/v1/stakeholders/[id]/ndas/route";
import { PATCH as updateNda } from "@/app/api/v1/stakeholders/[id]/ndas/[ndaId]/route";
import { POST as createIpAsset } from "@/app/api/v1/stakeholders/[id]/ip-assets/route";
import { PATCH as updateIpAsset } from "@/app/api/v1/stakeholders/[id]/ip-assets/[assetId]/route";
import { POST as createMilestone } from "@/app/api/v1/stakeholders/[id]/progress/milestones/route";
import { requireServerPermission } from "@/modules/auth/authorization";
import {
  createStakeholderIpAsset,
  createStakeholderMilestone,
  createStakeholderNda,
  parseIpAssetInput,
  parseMilestoneInput,
  parseNdaInput,
  updateStakeholderIpAsset,
  updateStakeholderNda,
} from "@/modules/stakeholders/domain-mutations";

describe("Stakeholder related mutation authorization", () => {
  beforeEach(() => {
    vi.mocked(requireServerPermission).mockReset();
    vi.mocked(createStakeholderIpAsset).mockReset();
    vi.mocked(createStakeholderMilestone).mockReset();
    vi.mocked(createStakeholderNda).mockReset();
    vi.mocked(updateStakeholderIpAsset).mockReset();
    vi.mocked(updateStakeholderNda).mockReset();
    vi.mocked(parseIpAssetInput).mockReset();
    vi.mocked(parseMilestoneInput).mockReset();
    vi.mocked(parseNdaInput).mockReset();
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: false, status: 403 });
  });

  it.each([
    ["NDA create", createNda, "stakeholder-nda:create", createStakeholderNda, parseNdaInput],
    ["IP asset create", createIpAsset, "stakeholder-ip:create", createStakeholderIpAsset, parseIpAssetInput],
    ["milestone create", createMilestone, "stakeholder-progress:update", createStakeholderMilestone, parseMilestoneInput],
  ] as const)("denies %s before parsing or mutating without its database permission", async (_label, route, permission, mutate, parse) => {
    const response = await route(new Request("http://localhost", {
      method: "POST",
      body: "{}",
    }), { params: Promise.resolve({ id: "stakeholder-1" }) });

    expect(response.status).toBe(403);
    expect(requireServerPermission).toHaveBeenCalledWith(permission);
    expect(parse).not.toHaveBeenCalled();
    expect(mutate).not.toHaveBeenCalled();
  });

  it("denies NDA metadata updates without stakeholder-nda:update", async () => {
    const response = await updateNda(new Request("http://localhost", {
      method: "PATCH",
      body: "{}",
    }), { params: Promise.resolve({ id: "stakeholder-1", ndaId: "nda-1" }) });

    expect(response.status).toBe(403);
    expect(requireServerPermission).toHaveBeenCalledWith("stakeholder-nda:update");
    expect(updateStakeholderNda).not.toHaveBeenCalled();
  });

  it("denies IP metadata updates without stakeholder-ip:update", async () => {
    const response = await updateIpAsset(new Request("http://localhost", {
      method: "PATCH",
      body: "{}",
    }), { params: Promise.resolve({ id: "stakeholder-1", assetId: "asset-1" }) });

    expect(response.status).toBe(403);
    expect(requireServerPermission).toHaveBeenCalledWith("stakeholder-ip:update");
    expect(updateStakeholderIpAsset).not.toHaveBeenCalled();
  });
});
