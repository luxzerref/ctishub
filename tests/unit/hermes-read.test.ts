import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/activities/read", () => ({
  ActivityQueryError: class ActivityQueryError extends Error {},
  getActivity: vi.fn(),
  listActivities: vi.fn(),
  listUpcomingActivities: vi.fn(),
  parseActivityListQuery: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/modules/dashboard/summary", () => ({
  getDashboardActivitySummary: vi.fn(),
  getDashboardSummary: vi.fn(),
  getDashboardVmSummary: vi.fn(),
  getRecentStakeholderActivity: vi.fn(),
  parseDashboardFilters: vi.fn(),
  stakeholderMetricsUnavailable: vi.fn(),
}));
vi.mock("@/modules/infrastructure/vm-assets/read", () => ({
  getVmAsset: vi.fn(),
  listVmAssets: vi.fn(),
}));
vi.mock("@/modules/stakeholders/read", () => ({
  StakeholderQueryError: class StakeholderQueryError extends Error {},
  getStakeholderOverview: vi.fn(),
  listStakeholders: vi.fn(),
  parseStakeholderListQuery: vi.fn(),
}));

import { listVmAssets } from "@/modules/infrastructure/vm-assets/read";
import { listHermesVmAssets } from "@/modules/integrations/hermes/read";
import type { HermesRequestContext } from "@/modules/integrations/hermes/gateway";

const context: HermesRequestContext = {
  client: {
    id: "client-id",
    clientId: "ctis-hermes-telegram-v02",
    scopes: ["vm-assets:read"],
  },
  assertion: {
    iss: "hermes-telegram-bridge-v02",
    aud: "ctis-hermes-gateway-v02",
    iat: 1,
    exp: 2,
    jti: "synthetic-test-jti-1234",
    event_type: "message",
    telegram_user_id: "123456",
    chat_id: "123456",
    chat_type: "private",
    update_id: "1",
    message_id: "1",
    challenge: "synthetic-message-challenge",
  },
  actor: { id: "user-id", permissions: new Set(["vm-assets:read"]) },
  identityLinkId: "link-id",
  requestId: "request-id",
};

describe("Hermes read projection", () => {
  beforeEach(() => vi.clearAllMocks());

  it("never serializes VM usernames, network identifiers, or credential material", async () => {
    vi.mocked(listVmAssets).mockResolvedValue({
      data: [
        {
          id: "vm-id",
          assetCode: "VM-01",
          name: "Synthetic VM",
          hostname: "private-hostname",
          ipAddress: "192.0.2.10",
          username: "secret-user",
          password: "secret-password",
          operatingSystem: "Linux",
          hypervisor: "KVM",
          environment: "DEMO",
          vCPU: 4,
          ramGB: { toString: () => "8" },
          storageGB: { toString: () => "100" },
          status: "ACTIVE",
          notes: "secret-note",
          owner: "secret-owner",
          createdAt: new Date("2026-01-01T00:00:00.000Z"),
          updatedAt: new Date("2026-01-02T00:00:00.000Z"),
          archivedAt: null,
        },
      ],
      next_cursor: null,
    } as never);

    const result = await listHermesVmAssets(context, new URLSearchParams("limit=5"));
    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain("secret-user");
    expect(serialized).not.toContain("secret-password");
    expect(serialized).not.toContain("private-hostname");
    expect(serialized).not.toContain("192.0.2.10");
    expect(serialized).not.toContain("secret-note");
    expect(result.data[0]).toMatchObject({
      asset_code: "VM-01",
      operating_system: "Linux",
      environment: "DEMO",
    });
  });
});
