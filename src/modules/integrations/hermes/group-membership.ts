/**
 * B3: CTIS server-side Telegram membership verification.
 * Fail-closed. Never accept membership assertions from an LLM.
 */

type TelegramMember = {
  status: string;
  is_member?: boolean;
};

export type MembershipTransport = {
  getBotId(): Promise<number>;
  getChatMember(chatId: string, userId: number): Promise<TelegramMember>;
};

export class GroupMembershipError extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = "GroupMembershipError";
  }
}

function isActiveMember(member: TelegramMember): boolean {
  if (["creator", "administrator", "member"].includes(member.status)) {
    return true;
  }
  return member.status === "restricted" && member.is_member === true;
}

export async function verifyTelegramGroupMembership(
  chatId: string,
  telegramUserId: string,
  transport: MembershipTransport,
): Promise<boolean> {
  if (
    !/^-[1-9]\d{5,19}$/.test(chatId) ||
    !/^[1-9]\d{0,15}$/.test(telegramUserId)
  ) {
    throw new GroupMembershipError("INVALID_ID");
  }

  try {
    const botId = await transport.getBotId();

    if (!Number.isSafeInteger(botId) || botId <= 0) {
      throw new GroupMembershipError("INVALID_BOT_ID");
    }

    const bot = await transport.getChatMember(chatId, botId);

    if (!["creator", "administrator"].includes(bot.status)) {
      throw new GroupMembershipError("BOT_NOT_ADMIN");
    }

    const userId = Number(telegramUserId);

    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw new GroupMembershipError("INVALID_USER_ID");
    }

    const member = await transport.getChatMember(chatId, userId);

    if (!isActiveMember(member)) {
      throw new GroupMembershipError("MEMBER_NOT_ACTIVE");
    }

    return true;
  } catch (error) {
    if (error instanceof GroupMembershipError) throw error;

    // Do not expose Telegram API internals or secrets.
    throw new GroupMembershipError("MEMBERSHIP_UNVERIFIED");
  }
}

type TelegramResponse = {
  ok?: boolean;
  result?: Record<string, unknown>;
};

export function createTelegramMembershipTransport(
  token: string,
): MembershipTransport {
  if (!/^\d+:[A-Za-z0-9_-]+$/.test(token)) {
    throw new GroupMembershipError("TOKEN_NOT_CONFIGURED");
  }

  async function call(
    method: "getMe" | "getChatMember",
    params: Record<string, string | number> = {},
  ): Promise<Record<string, unknown>> {
    try {
      const response = await fetch(
        `https://api.telegram.org/bot${token}/${method}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(params),
          signal: AbortSignal.timeout(8000),
          cache: "no-store",
          redirect: "error",
        },
      );

      if (!response.ok) {
        throw new Error("Telegram API request failed");
      }

      const data = (await response.json()) as TelegramResponse;

      if (
        data.ok !== true ||
        !data.result ||
        typeof data.result !== "object" ||
        Array.isArray(data.result)
      ) {
        throw new Error("Invalid Telegram API response");
      }

      return data.result;
    } catch {
      throw new GroupMembershipError("MEMBERSHIP_UNVERIFIED");
    }
  }

  return {
    async getBotId() {
      const result = await call("getMe");
      if (
        typeof result.id !== "number" ||
        !Number.isSafeInteger(result.id)
      ) {
        throw new GroupMembershipError("INVALID_BOT_ID");
      }
      return result.id;
    },

    async getChatMember(chatId, userId) {
      const result = await call("getChatMember", {
        chat_id: chatId,
        user_id: userId,
      });

      if (typeof result.status !== "string") {
        throw new GroupMembershipError("MEMBERSHIP_UNVERIFIED");
      }

      return {
        status: result.status,
        is_member:
          typeof result.is_member === "boolean"
            ? result.is_member
            : undefined,
      };
    },
  };
}
