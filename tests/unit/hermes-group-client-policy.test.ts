import { describe, expect, it } from "vitest";

import {
  assertGroupClientPolicy,
  GROUP_ACCESS_SCOPE,
} from "../../src/modules/integrations/hermes/group-client-policy";

import type {
  TelegramAssertion,
} from "../../src/modules/integrations/hermes/assertion";

const assertion = {
  telegram_user_id: "123456789",
  chat_id: "-1001234567890",
  chat_type: "supergroup",
  event_type: "message",
} as TelegramAssertion;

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

describe("B3 group client policy", () => {
  it("accepts an approved client and group", () => {
    expect(() =>
      assertGroupClientPolicy({ client, assertion }, env)
    ).not.toThrow();
  });

  it("is disabled by default", () => {
    expect(() =>
      assertGroupClientPolicy(
        { client, assertion },
        {} as NodeJS.ProcessEnv,
      )
    ).toThrow("GROUP_CRUD_DISABLED");
  });

  it("rejects a different client", () => {
    expect(() =>
      assertGroupClientPolicy({
        client: { ...client, clientId: "private-bridge" },
        assertion,
      }, env)
    ).toThrow("GROUP_NOT_ALLOWED");
  });

  it("rejects inactive clients", () => {
    expect(() =>
      assertGroupClientPolicy({
        client: { ...client, isActive: false },
        assertion,
      }, env)
    ).toThrow("GROUP_NOT_ALLOWED");
  });

  it("rejects missing group scope", () => {
    expect(() =>
      assertGroupClientPolicy({
        client: { ...client, scopes: [] },
        assertion,
      }, env)
    ).toThrow("GROUP_NOT_ALLOWED");
  });

  it("rejects private chat", () => {
    expect(() =>
      assertGroupClientPolicy({
        client,
        assertion: {
          ...assertion,
          chat_type: "private",
          chat_id: "123456789",
        },
      }, env)
    ).toThrow("INVALID_GROUP");
  });

  it("rejects unapproved groups", () => {
    expect(() =>
      assertGroupClientPolicy({
        client,
        assertion: {
          ...assertion,
          chat_id: "-1009999999999",
        },
      }, env)
    ).toThrow("GROUP_NOT_ALLOWED");
  });
});
