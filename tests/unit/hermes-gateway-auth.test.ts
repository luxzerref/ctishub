import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const database = vi.hoisted(() => ({
  clientFindFirst: vi.fn(),
  clientUpdate: vi.fn(),
  replayCreate: vi.fn(),
  linkFindFirst: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    integrationClient: { findFirst: database.clientFindFirst, update: database.clientUpdate },
    integrationAssertionReplay: { create: database.replayCreate },
    telegramIdentityLink: { findFirst: database.linkFindFirst },
  },
}));
vi.mock("@/modules/integrations/hermes/audit", () => ({ recordHermesAudit: vi.fn() }));

import { generateKeyPairSync, sign } from "node:crypto";
import { Prisma } from "@prisma/client";
import { authenticateHermesClient, authorizeHermesRequest, sha256 } from "@/modules/integrations/hermes/gateway";

const { privateKey, publicKey } = generateKeyPairSync("ed25519");
const publicKeyPem = publicKey.export({ type: "spki", format: "pem" }).toString();
const clientSecret = "synthetic-client-secret";
const client = {
  id: "integration-client-id",
  clientId: "ctis-hermes-telegram-v02",
  secretHash: sha256(clientSecret),
  assertionIssuer: "hermes-telegram-bridge-v02",
  scopes: ["dashboard:read", "stakeholders:read", "activities:read", "vm-assets:read", "integrations:hermes:link"],
  isActive: true,
};

function assertion(overrides: Record<string, unknown> = {}) {
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: "EdDSA", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      iss: client.assertionIssuer,
      aud: "ctis-hermes-gateway-v02",
      iat: now,
      exp: now + 60,
      jti: "unique-jti-value-123456789",
      event_type: "message",
      telegram_user_id: "123456789",
      chat_id: "123456789",
      chat_type: "private",
      update_id: "22",
      message_id: "5",
      challenge: "synthetic-message-challenge",
      ...overrides,
    }),
  ).toString("base64url");
  const signingInput = `${header}.${payload}`;
  return `${signingInput}.${sign(null, Buffer.from(signingInput), privateKey).toString("base64url")}`;
}

function gatewayRequest(token = assertion()) {
  return new Request("https://ctis.example.invalid/api/v1/integrations/hermes/v1/dashboard/summary", {
    headers: {
      "x-ctis-client-id": client.clientId,
      "x-ctis-client-secret": clientSecret,
      "x-ctis-telegram-assertion": token,
    },
  });
}

function linkedUser(permissions: string[]) {
  return {
    id: "ctis-user",
    roles: [
      {
        role: {
          permissions: permissions.map((code) => ({ permission: { code } })),
        },
      },
    ],
  };
}

describe("Hermes client authentication and linked-user authorization", () => {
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
    database.clientFindFirst.mockResolvedValue(client);
    database.clientUpdate.mockResolvedValue({});
    database.replayCreate.mockResolvedValue({});
    database.linkFindFirst.mockResolvedValue({ id: "link-id", user: linkedUser(["stakeholders:read"]) });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it("rejects invalid client credentials and inactive clients", async () => {
    await expect(
      authenticateHermesClient(
        new Request(gatewayRequest().url, {
          headers: {
            "x-ctis-client-id": client.clientId,
            "x-ctis-client-secret": "wrong-secret",
            "x-ctis-telegram-assertion": assertion(),
          },
        }),
      ),
    ).rejects.toMatchObject({ status: 401, code: "UNAUTHORIZED" });

    database.clientFindFirst.mockResolvedValueOnce({ ...client, isActive: false });
    await expect(authenticateHermesClient(gatewayRequest())).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHORIZED",
    });
  });

  it("rejects wrong issuer/audience, expired assertions, and non-private chat", async () => {
    await expect(authenticateHermesClient(gatewayRequest(assertion({ iss: "wrong-issuer" })))).rejects.toMatchObject({
      status: 401,
      code: "INVALID_ASSERTION",
    });
    await expect(authenticateHermesClient(gatewayRequest(assertion({ aud: "wrong-audience" })))).rejects.toMatchObject({
      status: 401,
      code: "INVALID_ASSERTION",
    });
    const now = Math.floor(Date.now() / 1000);
    await expect(
      authenticateHermesClient(gatewayRequest(assertion({ iat: now - 130, exp: now - 1 }))),
    ).rejects.toMatchObject({ status: 401, code: "ASSERTION_EXPIRED" });
    await expect(
      authenticateHermesClient(gatewayRequest(assertion({ chat_type: "group", chat_id: "-10099" }))),
    ).rejects.toMatchObject({ status: 401, code: "INVALID_ASSERTION" });
  });

  it("rejects replayed jti and Telegram identities without an active CTIS link", async () => {
    database.replayCreate.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("duplicate replay", { code: "P2002", clientVersion: "test" }),
    );
    await expect(authenticateHermesClient(gatewayRequest())).rejects.toMatchObject({
      status: 409,
      code: "REPLAYED_ASSERTION",
    });

    database.replayCreate.mockResolvedValue({});
    database.linkFindFirst.mockResolvedValue(null);
    await expect(authorizeHermesRequest(gatewayRequest(), "stakeholders:read")).rejects.toMatchObject({
      status: 403,
      code: "ACCOUNT_NOT_LINKED",
    });
  });

  it("requires both client scope and linked-user permission before authorizing read access", async () => {
    database.clientFindFirst.mockResolvedValueOnce({ ...client, scopes: ["dashboard:read"] });
    await expect(authorizeHermesRequest(gatewayRequest(), "stakeholders:read")).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN",
    });

    database.linkFindFirst.mockResolvedValueOnce({ id: "link-id", user: linkedUser([]) });
    await expect(authorizeHermesRequest(gatewayRequest(), "stakeholders:read")).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN",
    });
  });

  it("authorizes read-only access from the linked CTIS actor and scopes", async () => {
    const context = await authorizeHermesRequest(gatewayRequest(), "stakeholders:read");
    expect(context.actor.id).toBe("ctis-user");
    expect(context.identityLinkId).toBe("link-id");
    expect(context.client.scopes).not.toContain("integrations:hermes:mutate");
  });
});
