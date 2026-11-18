import { describe, expect, it } from "vitest";

import {
  assertGroupTransportAllowed,
  readGroupPolicyConfig,
} from "../../src/modules/integrations/hermes/group-policy";

const valid = {
  telegram_user_id: "123456789",
  chat_id: "-1001234567890",
  chat_type: "supergroup",
  event_type: "message",
};

const config = {
  enabled: true,
  allowedChats: "-1001234567890",
};

describe("B3 Telegram group transport policy", () => {
  it("is disabled by default", () => {
    expect(
      readGroupPolicyConfig({} as NodeJS.ProcessEnv).enabled,
    ).toBe(false);
  });

  it("accepts whitelisted supergroup transport", () => {
    expect(() =>
      assertGroupTransportAllowed(valid, config),
    ).not.toThrow();
  });

  it("rejects disabled policy", () => {
    expect(() =>
      assertGroupTransportAllowed(valid, {
        ...config,
        enabled: false,
      }),
    ).toThrowError("GROUP_CRUD_DISABLED");
  });

  it("rejects unknown groups", () => {
    expect(() =>
      assertGroupTransportAllowed({
        ...valid,
        chat_id: "-1009999999999",
      }, config),
    ).toThrowError("GROUP_NOT_ALLOWED");
  });

  it("rejects private chat", () => {
    expect(() =>
      assertGroupTransportAllowed({
        ...valid,
        chat_type: "private",
      }, config),
    ).toThrowError("INVALID_GROUP");
  });

  it("rejects invalid Telegram user ID", () => {
    expect(() =>
      assertGroupTransportAllowed({
        ...valid,
        telegram_user_id: "admin",
      }, config),
    ).toThrowError("INVALID_ACTOR");
  });

  it("rejects channel messages", () => {
    expect(() =>
      assertGroupTransportAllowed({
        ...valid,
        chat_type: "channel",
      }, config),
    ).toThrowError("INVALID_GROUP");
  });

  it("rejects malformed allowlists", () => {
    expect(() =>
      assertGroupTransportAllowed(valid, {
        enabled: true,
        allowedChats: "-1001234567890,invalid",
      }),
    ).toThrowError("GROUP_NOT_ALLOWED");
  });

  it("rejects unsupported event types", () => {
    expect(() =>
      assertGroupTransportAllowed({
        ...valid,
        event_type: "unknown",
      }, config),
    ).toThrowError("INVALID_EVENT");
  });
});
