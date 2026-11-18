import {
  afterEach, beforeEach, describe, expect, it, vi,
} from "vitest";
import {
  generateKeyPairSync, randomUUID, sign,
} from "node:crypto";
import { Prisma } from "@prisma/client";

const db = vi.hoisted(() => ({
  findClient: vi.fn(),
  updateClient: vi.fn(),
  createReplay: vi.fn(),
}));

const audit = vi.hoisted(() => vi.fn());

vi.mock("@/lib/prisma", () => ({
  prisma: {
    integrationClient: {
      findFirst: db.findClient,
      update: db.updateClient,
    },
    integrationAssertionReplay: {
      create: db.createReplay,
    },
  },
}));

vi.mock("@/modules/integrations/hermes/audit", () => ({
  recordHermesAudit: audit,
}));

import {
  authenticateHermesGroupClient,
  sha256,
} from "@/modules/integrations/hermes/gateway";
import {
  GROUP_ACCESS_SCOPE,
} from "@/modules/integrations/hermes/group-client-policy";

const groupId = "-1001234567890";
const telegramUserId = "123456789";
const secret = "synthetic-group-client-secret";

const { privateKey, publicKey } = generateKeyPairSync("ed25519");
const publicKeyPem = publicKey.export({
  type: "spki",
  format: "pem",
}).toString();

const client = {
  id: "test-group-client-id",
  clientId: "ctis-group-test",
  secretHash: sha256(secret),
  assertionIssuer: "hermes-group-test",
  scopes: [GROUP_ACCESS_SCOPE],
  isActive: true,
};

function signedAssertion(
  overrides: Record<string, unknown> = {},
) {
  const now = Math.floor(Date.now() / 1000);

  const header = Buffer.from(
    JSON.stringify({ alg: "EdDSA", typ: "JWT" }),
  ).toString("base64url");

  const payload = Buffer.from(JSON.stringify({
    iss: client.assertionIssuer,
    aud: "ctis-hermes-gateway-v02",
    iat: now,
    exp: now + 60,
    jti: randomUUID(),
    event_type: "message",
    telegram_user_id: telegramUserId,
    chat_id: groupId,
    chat_type: "supergroup",
    update_id: "10001",
    message_id: "10002",
    challenge: "synthetic-group-challenge",
    ...overrides,
  })).toString("base64url");

  const data = `${header}.${payload}`;

  return `${data}.${sign(
    null, Buffer.from(data), privateKey,
  ).toString("base64url")}`;
}

function request(
  assertion = signedAssertion(),
  clientSecret = secret,
) {
  return new Request(
    "https://ctis.example.invalid/api/v1/integrations/hermes/v1/group/auth-check",
    {
      method: "POST",
      headers: {
        "x-ctis-client-id": client.clientId,
        "x-ctis-client-secret": clientSecret,
        "x-ctis-telegram-assertion": assertion,
      },
    },
  );
}

function telegramApi(
  userStatus = "member",
  botStatus = "administrator",
) {
  return vi.fn(async (url: string, options: RequestInit) => {
    const body = JSON.parse(String(options.body ?? "{}"));

    if (url.endsWith("/getMe")) {
      return Response.json({
        ok: true,
        result: { id: 987654321 },
      });
    }

    if (url.endsWith("/getChatMember")) {
      return Response.json({
        ok: true,
        result: body.user_id === 987654321
          ? { status: botStatus }
          : { status: userStatus },
      });
    }

    return Response.json({ ok: false }, { status: 404 });
  });
}

describe("B3 group gateway authentication integration", () => {
  beforeEach(() => {
    vi.stubEnv("HERMES_INTEGRATION_ENABLED", "true");
    vi.stubEnv("HERMES_SEC_POLICY_APPROVED", "true");
    vi.stubEnv("HERMES_INT_APPROVAL_RECEIVED", "true");
    vi.stubEnv("HERMES_BRIDGE_PROVENANCE_VERIFIED", "true");
    vi.stubEnv("HERMES_TRANSPORT_MODE", "https");
    vi.stubEnv("HERMES_TRUSTED_PROXY_TLS_TERMINATION", "false");
    vi.stubEnv("CTIS_PUBLIC_ORIGIN", "https://ctis.example.invalid");
    vi.stubEnv("HERMES_GATEWAY_AUDIENCE", "ctis-hermes-gateway-v02");
    vi.stubEnv("HERMES_TELEGRAM_ASSERTION_PUBLIC_KEY", publicKeyPem);
    vi.stubEnv("HERMES_GROUP_ASSERTION_PUBLIC_KEY", publicKeyPem);

    vi.stubEnv("HERMES_GROUP_AUTH_ENABLED", "true");
    vi.stubEnv("HERMES_GROUP_CRUD_ENABLED", "false");
    vi.stubEnv("HERMES_GROUP_CLIENT_ID", client.clientId);
    vi.stubEnv("HERMES_GROUP_ALLOWED_CHATS", groupId);
    vi.stubEnv(
      "HERMES_GROUP_TELEGRAM_BOT_TOKEN",
      "123456:synthetic-test-token",
    );

    db.findClient.mockResolvedValue(client);
    db.updateClient.mockResolvedValue({});
    db.createReplay.mockResolvedValue({});
    audit.mockResolvedValue(undefined);

    vi.stubGlobal("fetch", telegramApi());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it("authenticates a signed assertion for an active member", async () => {
    const result = await authenticateHermesGroupClient(request());

    expect(result.actor.telegramUserId).toBe(telegramUserId);
    expect(result.actor.telegramChatId).toBe(groupId);
    expect(db.createReplay).toHaveBeenCalledOnce();
    expect(db.updateClient).toHaveBeenCalledOnce();
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({ outcome: "succeeded" }),
    );
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("rejects missing dedicated group public key", async () => {
    vi.stubEnv("HERMES_GROUP_ASSERTION_PUBLIC_KEY", "");

    await expect(
      authenticateHermesGroupClient(request()),
    ).rejects.toMatchObject({
      status: 503,
      code: "INTEGRATION_NOT_CONFIGURED",
    });

    expect(db.createReplay).not.toHaveBeenCalled();
  });

  it("does not fall back to the private-chat public key", async () => {
    const otherKey = generateKeyPairSync("ed25519").publicKey.export({
      type: "spki",
      format: "pem",
    }).toString();

    vi.stubEnv("HERMES_GROUP_ASSERTION_PUBLIC_KEY", otherKey);

    await expect(
      authenticateHermesGroupClient(request()),
    ).rejects.toMatchObject({
      status: 401,
      code: "INVALID_ASSERTION",
    });

    expect(db.createReplay).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects a replayed assertion", async () => {
    db.createReplay.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError(
        "duplicate",
        { code: "P2002", clientVersion: "test" },
      ),
    );

    await expect(
      authenticateHermesGroupClient(request()),
    ).rejects.toMatchObject({
      status: 409,
      code: "REPLAYED_ASSERTION",
    });
  });

  it("rejects invalid client credentials", async () => {
    await expect(
      authenticateHermesGroupClient(
        request(signedAssertion(), "incorrect-secret"),
      ),
    ).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHORIZED",
    });

    expect(db.createReplay).not.toHaveBeenCalled();
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({
        outcome: "denied",
        reasonCode: "INVALID_CREDENTIAL",
      }),
    );
  });

  it("rejects clients without the group scope", async () => {
    db.findClient.mockResolvedValueOnce({
      ...client, scopes: ["dashboard:read"],
    });

    await expect(
      authenticateHermesGroupClient(request()),
    ).rejects.toMatchObject({ status: 403 });

    expect(db.createReplay).not.toHaveBeenCalled();
  });

  it("rejects inactive group members", async () => {
    vi.stubGlobal("fetch", telegramApi("left"));

    await expect(
      authenticateHermesGroupClient(request()),
    ).rejects.toMatchObject({
      status: 403,
      code: "GROUP_MEMBERSHIP_DENIED",
    });

    expect(db.createReplay).not.toHaveBeenCalled();
  });

  it("rejects requests when the bot is not an admin", async () => {
    vi.stubGlobal("fetch", telegramApi("member", "member"));

    await expect(
      authenticateHermesGroupClient(request()),
    ).rejects.toMatchObject({
      status: 403,
      code: "GROUP_MEMBERSHIP_DENIED",
    });
  });

  it("fails closed when Telegram API is unavailable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("Network down")),
    );

    await expect(
      authenticateHermesGroupClient(request()),
    ).rejects.toMatchObject({
      status: 403,
      code: "GROUP_MEMBERSHIP_DENIED",
    });

    expect(db.createReplay).not.toHaveBeenCalled();
  });

  it("rejects an invalid Ed25519 signature", async () => {
    const token = signedAssertion();
    const tampered = token.replace(/\.[^.]+$/, ".invalidsignature");

    await expect(
      authenticateHermesGroupClient(request(tampered)),
    ).rejects.toMatchObject({
      status: 401,
      code: "INVALID_ASSERTION",
    });

    expect(fetch).not.toHaveBeenCalled();
    expect(db.createReplay).not.toHaveBeenCalled();
  });

  it("rejects private chats on the group endpoint", async () => {
    await expect(
      authenticateHermesGroupClient(
        request(signedAssertion({
          chat_type: "private",
          chat_id: telegramUserId,
        })),
      ),
    ).rejects.toMatchObject({ status: 403 });

    expect(fetch).not.toHaveBeenCalled();
  });

  it("keeps auth disabled when only CRUD flag is enabled", async () => {
    vi.stubEnv("HERMES_GROUP_AUTH_ENABLED", "false");
    vi.stubEnv("HERMES_GROUP_CRUD_ENABLED", "true");

    await expect(
      authenticateHermesGroupClient(request()),
    ).rejects.toMatchObject({
      status: 503,
      code: "GROUP_CRUD_DISABLED",
    });

    expect(fetch).not.toHaveBeenCalled();
    expect(db.createReplay).not.toHaveBeenCalled();
  });
});
