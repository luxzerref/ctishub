/**
 * B3.2a: Telegram group transport policy.
 *
 * IMPORTANT:
 * This is NOT sufficient authorization for CRUD.
 * The caller must separately verify:
 * - client authentication and signed assertion
 * - assertion replay protection
 * - current Telegram group membership
 * - resource-level authorization
 * - mutation confirmation and audit
 */

export type GroupTransportAssertion = {
  telegram_user_id: string;
  chat_id: string;
  chat_type: string;
  event_type: string;
};

export class GroupPolicyError extends Error {
  constructor(
    readonly code:
      | "GROUP_CRUD_DISABLED"
      | "INVALID_GROUP"
      | "GROUP_NOT_ALLOWED"
      | "INVALID_ACTOR"
      | "INVALID_EVENT",
  ) {
    super(code);
    this.name = "GroupPolicyError";
  }
}

const TELEGRAM_USER_ID = /^[1-9]\d{0,19}$/;
const TELEGRAM_GROUP_ID = /^-[1-9]\d{5,19}$/;

export type GroupPolicyConfig = {
  enabled: boolean;
  allowedChats: string;
};

export function readGroupPolicyConfig(
  env: NodeJS.ProcessEnv = process.env,
): GroupPolicyConfig {
  return {
    enabled: env.HERMES_GROUP_CRUD_ENABLED === "true",
    allowedChats: env.HERMES_GROUP_ALLOWED_CHATS ?? "",
  };
}

export function assertGroupTransportAllowed(
  assertion: GroupTransportAssertion,
  config: GroupPolicyConfig,
): void {
  if (!config.enabled) {
    throw new GroupPolicyError("GROUP_CRUD_DISABLED");
  }

  if (
    !["group", "supergroup"].includes(assertion.chat_type) ||
    !TELEGRAM_GROUP_ID.test(assertion.chat_id)
  ) {
    throw new GroupPolicyError("INVALID_GROUP");
  }

  if (!TELEGRAM_USER_ID.test(assertion.telegram_user_id)) {
    throw new GroupPolicyError("INVALID_ACTOR");
  }

  if (!["message", "callback_query"].includes(assertion.event_type)) {
    throw new GroupPolicyError("INVALID_EVENT");
  }

  const rawEntries = config.allowedChats.split(",").map(v => v.trim());

  // Malformed entries cause the complete allowlist to fail closed.
  if (
    rawEntries.length === 0 ||
    rawEntries.some(v => !TELEGRAM_GROUP_ID.test(v))
  ) {
    throw new GroupPolicyError("GROUP_NOT_ALLOWED");
  }

  if (!new Set(rawEntries).has(assertion.chat_id)) {
    throw new GroupPolicyError("GROUP_NOT_ALLOWED");
  }
}
