import { generateKeyPairSync, sign } from "node:crypto";
import { describe, expect, it } from "vitest";

import {
  requirePrivateChat,
  verifyTelegramAssertion,
} from "../../src/modules/integrations/hermes/assertion";

import {
  assertGroupTransportAllowed,
} from "../../src/modules/integrations/hermes/group-policy";

const { publicKey, privateKey } = generateKeyPairSync("ed25519");

const publicPem = publicKey.export({
  format: "pem",
  type: "spki",
}).toString();

function makeToken(overrides: Record<string, unknown> = {}) {
  const now = Math.floor(Date.now() / 1000);

  const payload = {
    iss: "test-hermes",
    aud: "test-ctis",
    iat: now,
    exp: now + 60,
    jti: "b3groupassertiontest123",
    event_type: "message",
    telegram_user_id: "123456789",
    chat_id: "-1001234567890",
    chat_type: "supergroup",
    update_id: "10001",
    message_id: "10002",
    challenge: "test-message",
    ...overrides,
  };

  const header = Buffer.from(
    JSON.stringify({ alg: "EdDSA", typ: "JWT" }),
  ).toString("base64url");

  const body = Buffer.from(
    JSON.stringify(payload),
  ).toString("base64url");

  const input = `${header}.${body}`;
  const signature = sign(null, Buffer.from(input), privateKey)
    .toString("base64url");

  return `${input}.${signature}`;
}

function verifyToken(token: string) {
  return verifyTelegramAssertion(
    token,
    publicPem,
    "test-hermes",
    "test-ctis",
  );
}

describe("B3 signed Telegram group assertion", () => {
  it("accepts signed supergroup assertion", () => {
    const assertion = verifyToken(makeToken());

    expect(assertion.chat_id).toBe("-1001234567890");
    expect(assertion.telegram_user_id).toBe("123456789");
  });

  it("still rejects group assertion from private-chat policy", () => {
    const assertion = verifyToken(makeToken());

    expect(() => requirePrivateChat(assertion))
      .toThrow("INVALID_ASSERTION");
  });

  it("preserves valid private-chat assertion", () => {
    const assertion = verifyToken(makeToken({
      chat_id: "123456789",
      chat_type: "private",
    }));

    expect(() => requirePrivateChat(assertion))
      .not.toThrow();
  });

  it("rejects negative Telegram user ID", () => {
    expect(() => verifyToken(makeToken({
      telegram_user_id: "-1001234567890",
    }))).toThrow("INVALID_ASSERTION");
  });

  it("rejects malformed group ID", () => {
    expect(() => verifyToken(makeToken({
      chat_id: "-invalid",
    }))).toThrow("INVALID_ASSERTION");
  });

  it("rejects a modified assertion signature", () => {
    const parts = makeToken().split(".");
    const modifiedBody = Buffer.from(JSON.stringify({
      iss: "test-hermes",
      aud: "test-ctis",
      chat_id: "-1009999999999",
    })).toString("base64url");

    expect(() => verifyToken(
      `${parts[0]}.${modifiedBody}.${parts[2]}`
    )).toThrow("INVALID_ASSERTION");
  });

  it("accepts signed assertion for approved group", () => {
    const assertion = verifyToken(makeToken());

    expect(() => assertGroupTransportAllowed(assertion, {
      enabled: true,
      allowedChats: "-1001234567890",
    })).not.toThrow();
  });

  it("rejects signed assertion from unapproved group", () => {
    const assertion = verifyToken(makeToken());

    expect(() => assertGroupTransportAllowed(assertion, {
      enabled: true,
      allowedChats: "-1009999999999",
    })).toThrow("GROUP_NOT_ALLOWED");
  });

  it("rejects group access when feature disabled", () => {
    const assertion = verifyToken(makeToken());

    expect(() => assertGroupTransportAllowed(assertion, {
      enabled: false,
      allowedChats: "-1001234567890",
    })).toThrow("GROUP_CRUD_DISABLED");
  });
});
