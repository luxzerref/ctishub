import { beforeEach, describe, expect, it, vi } from "vitest";

const database = vi.hoisted(() => ({
  clientFindFirst: vi.fn(),
  challengeCreate: vi.fn(),
  challengeUpdateMany: vi.fn(),
  challengeFindFirst: vi.fn(),
  linkFindFirst: vi.fn(),
  linkCreate: vi.fn(),
  linkUpdateMany: vi.fn(),
  auditCreate: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    integrationClient: { findFirst: database.clientFindFirst },
    integrationLinkChallenge: {
      create: database.challengeCreate,
      updateMany: database.challengeUpdateMany,
      findFirst: database.challengeFindFirst,
    },
    telegramIdentityLink: {
      findFirst: database.linkFindFirst,
      create: database.linkCreate,
      updateMany: database.linkUpdateMany,
    },
    auditLog: { create: database.auditCreate },
    $transaction: database.transaction,
  },
}));
vi.mock("@/modules/auth/authorization", () => ({
  assertUserPermission: vi.fn().mockResolvedValue(undefined),
}));

import {
  approveLinkChallenge,
  completeLinkChallenge,
  createLinkChallenge,
} from "@/modules/integrations/hermes/linking";

const transaction = {
  integrationLinkChallenge: {
    create: database.challengeCreate,
    updateMany: database.challengeUpdateMany,
    findFirst: database.challengeFindFirst,
  },
  telegramIdentityLink: {
    findFirst: database.linkFindFirst,
    create: database.linkCreate,
    updateMany: database.linkUpdateMany,
  },
  auditLog: { create: database.auditCreate },
};

describe("Hermes account linking lifecycle", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("HERMES_CLIENT_ID", "ctis-hermes-telegram-v02");
    database.clientFindFirst.mockResolvedValue({
      id: "client-id",
      isActive: true,
      scopes: ["integrations:hermes:link"],
    });
    database.transaction.mockImplementation((callback: (tx: typeof transaction) => unknown) => callback(transaction));
    database.challengeUpdateMany.mockResolvedValue({ count: 1 });
    database.challengeCreate.mockImplementation(({ data }: { data: { expiresAt: Date } }) => ({
      id: "challenge-id",
      expiresAt: data.expiresAt,
    }));
    database.auditCreate.mockResolvedValue({});
  });

  it("creates one ten-minute challenge and stores only its hash", async () => {
    const startedAt = Date.now();
    const result = await createLinkChallenge("ctis-user");
    const createData = database.challengeCreate.mock.calls[0]?.[0].data;
    expect(result.challenge_id).toBe("challenge-id");
    expect(result.challenge).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(createData.challengeHash).not.toBe(result.challenge);
    expect(createData.challengeHash).toMatch(/^[a-f0-9]{64}$/);
    expect(createData.expiresAt.getTime()).toBeGreaterThanOrEqual(startedAt + 9 * 60 * 1000);
    expect(createData.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 10 * 60 * 1000);
    expect(createData.userId).toBe("ctis-user");
  });

  it("rejects expired challenges for completion and approval", async () => {
    database.challengeFindFirst.mockResolvedValue(null);
    await expect(
      completeLinkChallenge({
        client: { id: "client-id", clientId: "ctis-hermes-telegram-v02", scopes: ["integrations:hermes:link"] },
        assertion: {
          iss: "hermes-telegram-bridge-v02",
          aud: "ctis-hermes-gateway-v02",
          iat: 1,
          exp: 2,
          jti: "unique-test-jti-123456789",
          event_type: "message",
          telegram_user_id: "123456",
          chat_id: "123456",
          chat_type: "private",
          update_id: "11",
          message_id: "22",
          challenge: "one-time-challenge",
        },
        requestId: "request-id",
      }),
    ).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });
    await expect(approveLinkChallenge("challenge-id", "ctis-user")).rejects.toMatchObject({
      status: 404,
      code: "NOT_FOUND",
    });
    expect(database.linkCreate).not.toHaveBeenCalled();
  });

  it("requires an explicit CTIS approval before persisting the Telegram link", async () => {
    database.challengeFindFirst.mockResolvedValue({
      id: "challenge-id",
      clientId: "client-id",
      telegramUserId: "123456",
      telegramChatId: "123456",
    });
    database.linkFindFirst.mockResolvedValue(null);
    database.linkCreate.mockResolvedValue({
      id: "link-id",
      linkedAt: new Date("2026-10-17T09:00:00.000Z"),
    });
    const result = await approveLinkChallenge("challenge-id", "ctis-user");
    expect(result.link_id).toBe("link-id");
    expect(database.linkCreate).toHaveBeenCalledWith({
      data: {
        clientId: "client-id",
        userId: "ctis-user",
        telegramUserId: "123456",
      },
      select: { id: true, linkedAt: true },
    });
    expect(database.challengeUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ status: "ASSERTED" }) }),
    );
  });
});
