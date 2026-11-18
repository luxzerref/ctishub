import {
  assertGroupTransportAllowed,
  readGroupPolicyConfig,
  GroupPolicyError,
} from "./group-policy";

import type { TelegramAssertion } from "./assertion";

export const GROUP_ACCESS_SCOPE =
  "integrations:hermes:group:access";

export type GroupClientPolicyInput = {
  client: {
    clientId: string;
    isActive: boolean;
    scopes: string[];
  };
  assertion: TelegramAssertion;
};

export function assertGroupClientPolicy(
  input: GroupClientPolicyInput,
  env: NodeJS.ProcessEnv = process.env,
): void {
  const config = readGroupPolicyConfig(env);

  // Keep all group operations disabled unless explicitly approved.
  if (!config.enabled) {
    throw new GroupPolicyError("GROUP_CRUD_DISABLED");
  }

  const expectedClient = env.HERMES_GROUP_CLIENT_ID;

  if (
    !expectedClient ||
    input.client.clientId !== expectedClient ||
    !input.client.isActive ||
    !input.client.scopes.includes(GROUP_ACCESS_SCOPE)
  ) {
    throw new GroupPolicyError("GROUP_NOT_ALLOWED");
  }

  assertGroupTransportAllowed(input.assertion, config);
}

// B3_GROUP_AUTH_ONLY_POLICY
// This wrapper is ONLY for authentication checks, never CRUD mutations.
export function groupAuthOnlyEnvironment(
  env: NodeJS.ProcessEnv = process.env,
): NodeJS.ProcessEnv {
  return {
    ...env,
    HERMES_GROUP_CRUD_ENABLED:
      env.HERMES_GROUP_AUTH_ENABLED === "true" ? "true" : "false",
  };
}
