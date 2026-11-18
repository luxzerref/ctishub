import { describe, expect, it, vi } from "vitest";

import {
  verifyTelegramGroupMembership,
  type MembershipTransport,
} from "../../src/modules/integrations/hermes/group-membership";

const group = "-1001234567890";
const user = "123456789";

function makeTransport(
  botStatus = "administrator",
  userStatus = "member",
  isMember = true,
) {
  return {
    getBotId: vi.fn(async () => 987654321),
    getChatMember: vi.fn(async (_chat: string, id: number) => {
      if (id === 987654321) return { status: botStatus };
      return { status: userStatus, is_member: isMember };
    }),
  } satisfies MembershipTransport;
}

describe("B3 Telegram membership authorization", () => {
  it("accepts an active member", async () => {
    expect(await verifyTelegramGroupMembership(
      group, user, makeTransport(),
    )).toBe(true);
  });

  it("rejects when bot is not admin", async () => {
    await expect(verifyTelegramGroupMembership(
      group, user, makeTransport("member"),
    )).rejects.toThrow("BOT_NOT_ADMIN");
  });

  it("rejects a user who left the group", async () => {
    await expect(verifyTelegramGroupMembership(
      group, user, makeTransport("administrator", "left"),
    )).rejects.toThrow("MEMBER_NOT_ACTIVE");
  });

  it("accepts an active restricted member", async () => {
    expect(await verifyTelegramGroupMembership(
      group, user,
      makeTransport("administrator", "restricted", true),
    )).toBe(true);
  });

  it("rejects an inactive restricted member", async () => {
    await expect(verifyTelegramGroupMembership(
      group, user,
      makeTransport("administrator", "restricted", false),
    )).rejects.toThrow("MEMBER_NOT_ACTIVE");
  });

  it("rejects an invalid group ID", async () => {
    const transport = makeTransport();

    await expect(verifyTelegramGroupMembership(
      "123456789", user, transport,
    )).rejects.toThrow("INVALID_ID");

    expect(transport.getBotId).not.toHaveBeenCalled();
  });

  it("rejects an invalid user ID", async () => {
    await expect(verifyTelegramGroupMembership(
      group, "admin", makeTransport(),
    )).rejects.toThrow("INVALID_ID");
  });

  it("fails closed when Telegram API fails", async () => {
    const transport = makeTransport();
    transport.getBotId.mockRejectedValueOnce(
      new Error("Network unavailable"),
    );

    await expect(verifyTelegramGroupMembership(
      group, user, transport,
    )).rejects.toThrow("MEMBERSHIP_UNVERIFIED");
  });
});
