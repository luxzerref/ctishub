import { describe, expect, it } from "vitest";
import {
  assertGroupClientPolicy,
  GROUP_ACCESS_SCOPE,
  groupAuthOnlyEnvironment,
} from "../../src/modules/integrations/hermes/group-client-policy";

const input = {
  client: {
    clientId: "ctis-group",
    isActive: true,
    scopes: [GROUP_ACCESS_SCOPE],
  },
  assertion: {
    telegram_user_id: "123456789",
    chat_id: "-1001234567890",
    chat_type: "supergroup",
    event_type: "message",
  },
} as Parameters<typeof assertGroupClientPolicy>[0];

function config(auth: string, crud: string) {
  return {
    NODE_ENV: "test",
    HERMES_GROUP_AUTH_ENABLED: auth,
    HERMES_GROUP_CRUD_ENABLED: crud,
    HERMES_GROUP_CLIENT_ID: "ctis-group",
    HERMES_GROUP_ALLOWED_CHATS: "-1001234567890",
  } as NodeJS.ProcessEnv;
}

describe("B3 AUTH / CRUD feature flag isolation", () => {
  it("rejects authentication when both flags are disabled", () => {
    const env = groupAuthOnlyEnvironment(config("false", "false"));
    expect(() => assertGroupClientPolicy(input, env)).toThrow();
  });

  it("allows auth policy while CRUD remains disabled", () => {
    const env = config("true", "false");
    expect(() =>
      assertGroupClientPolicy(input, groupAuthOnlyEnvironment(env))
    ).not.toThrow();

    expect(() => assertGroupClientPolicy(input, env)).toThrow();
  });

  it("does not activate auth when only CRUD flag is enabled", () => {
    const env = config("false", "true");
    expect(() =>
      assertGroupClientPolicy(input, groupAuthOnlyEnvironment(env))
    ).toThrow();
  });

  it("does not mutate production configuration object", () => {
    const env = config("true", "false");
    groupAuthOnlyEnvironment(env);
    expect(env.HERMES_GROUP_CRUD_ENABLED).toBe("false");
  });
});
