import type { TelegramAssertion } from "./assertion";
import {
  assertGroupClientPolicy,
  type GroupClientPolicyInput,
} from "./group-client-policy";

export type VerifiedGroupActor = {
  telegramUserId: string;
  telegramChatId: string;
  requestId: string;
};

export type TrustedGroupAuthDependencies = {
  // Implementations must use trusted server-side services.
  verifyMembership: (
    chatId: string,
    userId: string,
  ) => Promise<boolean>;

  consumeAssertionReplay: (
    clientId: string,
    jti: string,
    expiresAt: Date,
  ) => Promise<boolean>;
};

export class GroupAuthorizationDenied extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = "GroupAuthorizationDenied";
  }
}

/**
 * Authorization gate for ALREADY authenticated clients
 * and cryptographically verified assertions.
 *
 * Do not pass raw HTTP body data to this function.
 * Do not wire this to mutations until trusted dependencies
 * and signed assertion verification are implemented.
 */
export async function authorizeVerifiedGroupAssertion(
  input: GroupClientPolicyInput & {
    assertion: TelegramAssertion;
    requestId: string;
  },
  deps: TrustedGroupAuthDependencies,
  env: NodeJS.ProcessEnv = process.env,
): Promise<VerifiedGroupActor> {
  assertGroupClientPolicy(input, env);

  const { assertion, client } = input;

  const member = await deps.verifyMembership(
    assertion.chat_id,
    assertion.telegram_user_id,
  );

  if (member !== true) {
    throw new GroupAuthorizationDenied(
      "MEMBERSHIP_NOT_VERIFIED",
    );
  }

  const consumed = await deps.consumeAssertionReplay(
    client.clientId,
    assertion.jti,
    new Date(assertion.exp * 1000),
  );

  if (consumed !== true) {
    throw new GroupAuthorizationDenied(
      "REPLAYED_ASSERTION",
    );
  }

  return {
    telegramUserId: assertion.telegram_user_id,
    telegramChatId: assertion.chat_id,
    requestId: input.requestId,
  };
}
