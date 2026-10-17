import { generateKeyPairSync, sign } from "node:crypto";
import { describe, expect, it } from "vitest";

import {
  AssertionError,
  requirePrivateChat,
  verifyTelegramAssertion,
} from "@/modules/integrations/hermes/assertion";

const { privateKey, publicKey } = generateKeyPairSync("ed25519");
const publicKeyPem = publicKey.export({ type: "spki", format: "pem" }).toString();

function signAssertion(payload: Record<string, unknown>) {
  const header = Buffer.from(JSON.stringify({ alg: "EdDSA", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const input = `${header}.${body}`;
  return `${input}.${sign(null, Buffer.from(input), privateKey).toString("base64url")}`;
}

function validPayload(overrides: Record<string, unknown> = {}) {
  const now = Math.floor(Date.now() / 1000);
  return {
    iss: "hermes-telegram-bridge-v02",
    aud: "ctis-hermes-gateway-v02",
    iat: now,
    exp: now + 60,
    jti: "unique-jti-value-123456789",
    event_type: "message",
    telegram_user_id: "123456789",
    chat_id: "123456789",
    chat_type: "private",
    update_id: "1001",
    message_id: "42",
    challenge: "random-message-challenge",
    ...overrides,
  };
}

describe("Hermes Telegram assertions", () => {
  it("accepts a valid short-lived EdDSA assertion and requires private chat identity binding", () => {
    const assertion = verifyTelegramAssertion(
      signAssertion(validPayload()),
      publicKeyPem,
      "hermes-telegram-bridge-v02",
      "ctis-hermes-gateway-v02",
    );
    expect(assertion.telegram_user_id).toBe("123456789");
    expect(() => requirePrivateChat(assertion)).not.toThrow();
  });

  it("rejects invalid issuer, audience, expiration, and non-private identity claims", () => {
    expect(() =>
      verifyTelegramAssertion(
        signAssertion(validPayload({ iss: "other-issuer" })),
        publicKeyPem,
        "hermes-telegram-bridge-v02",
        "ctis-hermes-gateway-v02",
      ),
    ).toThrow(new AssertionError("INVALID_ASSERTION"));
    expect(() =>
      verifyTelegramAssertion(
        signAssertion(validPayload({ aud: "other-audience" })),
        publicKeyPem,
        "hermes-telegram-bridge-v02",
        "ctis-hermes-gateway-v02",
      ),
    ).toThrow(new AssertionError("INVALID_ASSERTION"));
    const now = Math.floor(Date.now() / 1000);
    expect(() =>
      verifyTelegramAssertion(
        signAssertion(validPayload({ iat: now - 130, exp: now - 1 })),
        publicKeyPem,
        "hermes-telegram-bridge-v02",
        "ctis-hermes-gateway-v02",
      ),
    ).toThrow(new AssertionError("ASSERTION_EXPIRED"));
    expect(() =>
      verifyTelegramAssertion(
        signAssertion(validPayload({ iat: now, exp: now + 121 })),
        publicKeyPem,
        "hermes-telegram-bridge-v02",
        "ctis-hermes-gateway-v02",
      ),
    ).toThrow(new AssertionError("ASSERTION_EXPIRED"));
    const groupAssertion = verifyTelegramAssertion(
      signAssertion(validPayload({ chat_type: "group", chat_id: "100123" })),
      publicKeyPem,
      "hermes-telegram-bridge-v02",
      "ctis-hermes-gateway-v02",
    );
    expect(() => requirePrivateChat(groupAssertion)).toThrow(new AssertionError("INVALID_ASSERTION"));
    const mismatchedPrivateChat = verifyTelegramAssertion(
      signAssertion(validPayload({ chat_id: "987654321" })),
      publicKeyPem,
      "hermes-telegram-bridge-v02",
      "ctis-hermes-gateway-v02",
    );
    expect(() => requirePrivateChat(mismatchedPrivateChat)).toThrow(new AssertionError("INVALID_ASSERTION"));
  });

  it("rejects message assertions without challenge and callbacks without callback data", () => {
    expect(() =>
      verifyTelegramAssertion(
        signAssertion(validPayload({ challenge: undefined })),
        publicKeyPem,
        "hermes-telegram-bridge-v02",
        "ctis-hermes-gateway-v02",
      ),
    ).toThrow(new AssertionError("INVALID_ASSERTION"));
    expect(() =>
      verifyTelegramAssertion(
        signAssertion(validPayload({ event_type: "callback_query", callback_data: undefined })),
        publicKeyPem,
        "hermes-telegram-bridge-v02",
        "ctis-hermes-gateway-v02",
      ),
    ).toThrow(new AssertionError("INVALID_ASSERTION"));
  });
});
