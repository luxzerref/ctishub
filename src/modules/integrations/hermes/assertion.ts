import { createPublicKey, verify } from "node:crypto";

export type TelegramAssertion = {
  iss: string;
  aud: string;
  iat: number;
  exp: number;
  jti: string;
  event_type: "message" | "callback_query";
  telegram_user_id: string;
  chat_id: string;
  chat_type: "private" | "group" | "supergroup" | "channel";
  update_id: string;
  message_id: string;
  challenge?: string;
  callback_data?: string;
};

export class AssertionError extends Error {
  constructor(readonly code: "INVALID_ASSERTION" | "ASSERTION_EXPIRED" | "REPLAYED_ASSERTION") {
    super(code);
  }
}

function decodePart(value: string): Buffer {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new AssertionError("INVALID_ASSERTION");
  return Buffer.from(value, "base64url");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isTelegramId(value: unknown): value is string {
  return typeof value === "string" && /^\d{1,20}$/.test(value);
}

// B3_GROUP_CHAT_ID_SUPPORT
// Signed group/supergroup assertions may have negative chat IDs.
// User IDs remain positive; private chat restrictions stay unchanged.
function isTelegramChatId(value: unknown): value is string {
  return typeof value === "string" &&
    /^(?:\d{1,20}|-\d{1,20})$/.test(value);
}

function readAssertionPayload(payload: unknown, nowSeconds: number): TelegramAssertion {
  if (!isRecord(payload)) throw new AssertionError("INVALID_ASSERTION");

  const { iss, aud, iat, exp, jti, event_type, telegram_user_id, chat_id, chat_type, update_id, message_id } =
    payload;
  if (
    typeof iss !== "string" ||
    typeof aud !== "string" ||
    !Number.isSafeInteger(iat) ||
    !Number.isSafeInteger(exp) ||
    typeof jti !== "string" ||
    !/^[A-Za-z0-9_-]{16,128}$/.test(jti) ||
    (event_type !== "message" && event_type !== "callback_query") ||
    !isTelegramId(telegram_user_id) ||
    !isTelegramChatId(chat_id) ||
    !["private", "group", "supergroup", "channel"].includes(String(chat_type)) ||
    (typeof update_id !== "string" && typeof update_id !== "number") ||
    (typeof message_id !== "string" && typeof message_id !== "number")
  ) {
    throw new AssertionError("INVALID_ASSERTION");
  }
  if (
    (iat as number) > nowSeconds + 30 ||
    (exp as number) <= nowSeconds ||
    (exp as number) <= (iat as number) ||
    (exp as number) - (iat as number) > 120
  ) {
    throw new AssertionError("ASSERTION_EXPIRED");
  }

  if (event_type === "message" && (typeof payload.challenge !== "string" || payload.challenge.length > 128)) {
    throw new AssertionError("INVALID_ASSERTION");
  }
  if (
    event_type === "callback_query" &&
    (typeof payload.callback_data !== "string" || payload.callback_data.length > 64)
  ) {
    throw new AssertionError("INVALID_ASSERTION");
  }

  return {
    iss,
    aud,
    iat: iat as number,
    exp: exp as number,
    jti,
    event_type,
    telegram_user_id,
    chat_id,
    chat_type: chat_type as TelegramAssertion["chat_type"],
    update_id: String(update_id),
    message_id: String(message_id),
    ...(typeof payload.challenge === "string" ? { challenge: payload.challenge } : {}),
    ...(typeof payload.callback_data === "string" ? { callback_data: payload.callback_data } : {}),
  };
}

export function verifyTelegramAssertion(
  token: string,
  publicKeyPem: string,
  expectedIssuer: string,
  expectedAudience: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): TelegramAssertion {
  if (token.length > 8192) throw new AssertionError("INVALID_ASSERTION");
  const parts = token.split(".");
  if (parts.length !== 3) throw new AssertionError("INVALID_ASSERTION");

  try {
    const [encodedHeader, encodedPayload, encodedSignature] = parts;
    const header = JSON.parse(decodePart(encodedHeader).toString("utf8")) as unknown;
    if (!isRecord(header) || header.alg !== "EdDSA" || header.typ !== "JWT") {
      throw new AssertionError("INVALID_ASSERTION");
    }
    const payload = readAssertionPayload(JSON.parse(decodePart(encodedPayload).toString("utf8")) as unknown, nowSeconds);
    if (payload.iss !== expectedIssuer || payload.aud !== expectedAudience) {
      throw new AssertionError("INVALID_ASSERTION");
    }
    const publicKey = createPublicKey(publicKeyPem);
    const verified = verify(
      null,
      Buffer.from(`${encodedHeader}.${encodedPayload}`),
      publicKey,
      decodePart(encodedSignature),
    );
    if (!verified) throw new AssertionError("INVALID_ASSERTION");
    return payload;
  } catch (error) {
    if (error instanceof AssertionError) throw error;
    throw new AssertionError("INVALID_ASSERTION");
  }
}

export function requirePrivateChat(assertion: TelegramAssertion): void {
  if (assertion.chat_type !== "private" || assertion.chat_id !== assertion.telegram_user_id) {
    throw new AssertionError("INVALID_ASSERTION");
  }
}
