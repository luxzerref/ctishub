import { describe, expect, it, vi } from "vitest";

import {
  authorizeVerifiedGroupAssertion,
  type TrustedGroupAuthDependencies,
} from "../../src/modules/integrations/hermes/group-auth-guard";

import { GROUP_ACCESS_SCOPE } from
  "../../src/modules/integrations/hermes/group-client-policy";

import type { TelegramAssertion } from
  "../../src/modules/integrations/hermes/assertion";

const assertion = {
  iss: "test-hermes",
  aud: "test-ctis",
  iat: 100,
  exp: 200,
  jti: "b3-auth-test-unique-id",
  event_type: "message",
  telegram_user_id: "123456789",
  chat_id: "-1001234567890",
  chat_type: "supergroup",
  update_id: "10001",
  message_id: "10002",
  challenge: "test-challenge",
} satisfies TelegramAssertion;

const client = {
  clientId: "ctis-group",
  isActive: true,
  scopes: [GROUP_ACCESS_SCOPE],
};

const env = {
  NODE_ENV: "test",
  HERMES_GROUP_CRUD_ENABLED: "true",
  HERMES_GROUP_CLIENT_ID: "ctis-group",
  HERMES_GROUP_ALLOWED_CHATS: "-1001234567890",
} as NodeJS.ProcessEnv;

const input = {
  client,
  assertion,
  requestId: "req-test-001",
};

function dependencies(
  membership = true,
  replay = true,
) {
  return {
    verifyMembership: vi.fn(async () => membership),
    consumeAssertionReplay: vi.fn(async () => replay),
  } satisfies TrustedGroupAuthDependencies;
}

describe("B3 group authentication guard", () => {
  it("accepts verified member with fresh assertion", async () => {
    const deps = dependencies();

    const result = await authorizeVerifiedGroupAssertion(
      input, deps, env,
    );

    expect(result.telegramUserId).toBe("123456789");
    expect(result.telegramChatId).toBe("-1001234567890");
    expect(result.requestId).toBe("req-test-001");
    expect(deps.verifyMembership).toHaveBeenCalledOnce();
    expect(deps.consumeAssertionReplay).toHaveBeenCalledOnce();
  });

  it("rejects non-member", async () => {
    const deps = dependencies(false);

    await expect(
      authorizeVerifiedGroupAssertion(input, deps, env),
    ).rejects.toThrow("MEMBERSHIP_NOT_VERIFIED");

    expect(deps.consumeAssertionReplay).not.toHaveBeenCalled();
  });

  it("rejects replayed assertion", async () => {
    const deps = dependencies(true, false);

    await expect(
      authorizeVerifiedGroupAssertion(input, deps, env),
    ).rejects.toThrow("REPLAYED_ASSERTION");
  });

  it("fails closed if Telegram verification fails", async () => {
    const deps = dependencies();

    deps.verifyMembership.mockRejectedValueOnce(
      new Error("Telegram API unavailable"),
    );

    await expect(
      authorizeVerifiedGroupAssertion(input, deps, env),
    ).rejects.toThrow("Telegram API unavailable");

    expect(deps.consumeAssertionReplay).not.toHaveBeenCalled();
  });

  it("fails closed if replay storage fails", async () => {
    const deps = dependencies();

    deps.consumeAssertionReplay.mockRejectedValueOnce(
      new Error("Database unavailable"),
    );

    await expect(
      authorizeVerifiedGroupAssertion(input, deps, env),
    ).rejects.toThrow("Database unavailable");
  });

  it("rejects unknown group before checking membership", async () => {
    const deps = dependencies();

    await expect(
      authorizeVerifiedGroupAssertion({
        ...input,
        assertion: {
          ...assertion,
          chat_id: "-1009999999999",
        },
      }, deps, env),
    ).rejects.toThrow("GROUP_NOT_ALLOWED");

    expect(deps.verifyMembership).not.toHaveBeenCalled();
    expect(deps.consumeAssertionReplay).not.toHaveBeenCalled();
  });

  it("rejects disabled group CRUD", async () => {
    const deps = dependencies();

    await expect(
      authorizeVerifiedGroupAssertion(
        input,
        deps,
        { ...env, HERMES_GROUP_CRUD_ENABLED: "false" },
      ),
    ).rejects.toThrow("GROUP_CRUD_DISABLED");

    expect(deps.verifyMembership).not.toHaveBeenCalled();
  });

  it("rejects unauthorized integration client", async () => {
    const deps = dependencies();

    await expect(
      authorizeVerifiedGroupAssertion({
        ...input,
        client: { ...client, scopes: [] },
      }, deps, env),
    ).rejects.toThrow("GROUP_NOT_ALLOWED");

    expect(deps.verifyMembership).not.toHaveBeenCalled();
  });

  it("binds replay to client, JTI and expiry", async () => {
    const deps = dependencies();

    await authorizeVerifiedGroupAssertion(input, deps, env);

    expect(deps.consumeAssertionReplay).toHaveBeenCalledWith(
      "ctis-group",
      "b3-auth-test-unique-id",
      new Date(200000),
    );
  });
});
