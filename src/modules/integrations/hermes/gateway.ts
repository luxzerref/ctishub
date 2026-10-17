import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { recordHermesAudit } from "@/modules/integrations/hermes/audit";
import { verifyTelegramAssertion, requirePrivateChat, AssertionError, type TelegramAssertion } from "@/modules/integrations/hermes/assertion";

export class HermesGatewayError extends Error {
  constructor(
    readonly status: 400 | 401 | 403 | 404 | 409 | 503,
    readonly code: string,
  ) {
    super(code);
    this.name = "HermesGatewayError";
  }
}

export type HermesRequestContext = {
  client: { id: string; clientId: string; scopes: string[] };
  assertion: TelegramAssertion;
  actor: { id: string; permissions: ReadonlySet<string> };
  identityLinkId: string;
  requestId: string;
};

export type HermesClientAssertion = {
  client: { id: string; clientId: string; scopes: string[] };
  assertion: TelegramAssertion;
  requestId: string;
};

export function assertHermesPermission(context: HermesRequestContext, requiredPermission: string): void {
  if (
    !context.client.scopes.includes(requiredPermission) ||
    !context.actor.permissions.has(requiredPermission)
  ) {
    throw new HermesGatewayError(403, "FORBIDDEN");
  }
}

export function assertHermesCallbackBindingVerified(): void {
  // This repository has no verified Telegram update-to-callback binding implementation.
  throw new HermesGatewayError(503, "CALLBACK_BINDING_UNVERIFIED");
}

function hashSecret(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

function safeSecretMatch(presented: string, storedHash: string): boolean {
  if (!/^[a-f0-9]{64}$/.test(storedHash)) return false;
  const actual = hashSecret(presented);
  const expected = Buffer.from(storedHash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function constantTimeStringMatch(actual: string | null, expected: string): boolean {
  if (!actual || actual.length > 512) return false;
  const actualBytes = Buffer.from(actual, "utf8");
  const expectedBytes = Buffer.from(expected, "utf8");
  return actualBytes.length === expectedBytes.length && timingSafeEqual(actualBytes, expectedBytes);
}

function verifyGatewayConfiguration(request: Request): { audience: string; publicKey: string } {
  const transportMode = process.env.HERMES_TRANSPORT_MODE;
  const tlsTerminatedByTrustedProxy = process.env.HERMES_TRUSTED_PROXY_TLS_TERMINATION === "true";
  if (
    process.env.HERMES_INTEGRATION_ENABLED !== "true" ||
    process.env.HERMES_SEC_POLICY_APPROVED !== "true" ||
    process.env.HERMES_INT_APPROVAL_RECEIVED !== "true" ||
    process.env.HERMES_BRIDGE_PROVENANCE_VERIFIED !== "true" ||
    transportMode !== "https"
  ) {
    throw new HermesGatewayError(503, "INTEGRATION_DISABLED");
  }
  const configuredOrigin = process.env.CTIS_PUBLIC_ORIGIN;
  let publicOrigin: URL;
  try {
    publicOrigin = new URL(configuredOrigin ?? "");
  } catch {
    throw new HermesGatewayError(503, "INTEGRATION_NOT_CONFIGURED");
  }
  if (
    publicOrigin.protocol !== "https:" ||
    publicOrigin.origin !== configuredOrigin ||
    publicOrigin.pathname !== "/" ||
    publicOrigin.search ||
    publicOrigin.hash
  ) {
    throw new HermesGatewayError(503, "INTEGRATION_NOT_CONFIGURED");
  }

  if (tlsTerminatedByTrustedProxy) {
    const attestationSecret = process.env.HERMES_TRUSTED_PROXY_ATTESTATION_SECRET;
    if (
      !attestationSecret ||
      !constantTimeStringMatch(request.headers.get("x-ctis-proxy-attestation"), attestationSecret)
    ) {
      throw new HermesGatewayError(503, "INTEGRATION_DISABLED");
    }
  } else {
    const requestUrl = new URL(request.url);
    if (requestUrl.protocol !== "https:" || requestUrl.origin !== publicOrigin.origin) {
      throw new HermesGatewayError(503, "INTEGRATION_DISABLED");
    }
  }

  const audience = process.env.HERMES_GATEWAY_AUDIENCE;
  const publicKey = process.env.HERMES_TELEGRAM_ASSERTION_PUBLIC_KEY;
  if (!audience || !publicKey) throw new HermesGatewayError(503, "INTEGRATION_NOT_CONFIGURED");
  return { audience, publicKey: publicKey.replace(/\\n/g, "\n") };
}

export function assertHermesGatewayAvailable(request: Request): void {
  verifyGatewayConfiguration(request);
}

function readCredential(value: string | null, maximum: number): string {
  if (!value || value.length > maximum) throw new HermesGatewayError(401, "UNAUTHORIZED");
  return value;
}

export async function authenticateHermesClient(request: Request): Promise<HermesClientAssertion> {
  const requestId = randomUUID();
  const { audience, publicKey } = verifyGatewayConfiguration(request);
  const clientId = readCredential(request.headers.get("x-ctis-client-id"), 128);
  const secret = readCredential(request.headers.get("x-ctis-client-secret"), 512);
  const token = readCredential(request.headers.get("x-ctis-telegram-assertion"), 8192);
  const client = await prisma.integrationClient.findFirst({
    where: { clientId },
    select: { id: true, clientId: true, secretHash: true, assertionIssuer: true, scopes: true, isActive: true },
  });
  if (!client || !client.isActive || !safeSecretMatch(secret, client.secretHash)) {
    if (client) {
      await recordHermesAudit({
        clientId: client.id,
        requestId,
        action: "hermes.authentication.denied",
        entityType: "integration_client",
        entityId: client.id,
        outcome: "denied",
        reasonCode: "INVALID_CREDENTIAL",
      });
    }
    throw new HermesGatewayError(401, "UNAUTHORIZED");
  }

  let assertion: TelegramAssertion;
  try {
    assertion = verifyTelegramAssertion(token, publicKey, client.assertionIssuer, audience);
    requirePrivateChat(assertion);
  } catch (error) {
    if (error instanceof AssertionError) {
      await recordHermesAudit({
        clientId: client.id,
        requestId,
        action: "hermes.assertion.denied",
        entityType: "integration_client",
        entityId: client.id,
        outcome: "denied",
        reasonCode: error.code,
      });
      throw new HermesGatewayError(error.code === "REPLAYED_ASSERTION" ? 409 : 401, error.code);
    }
    throw error;
  }

  try {
    await prisma.integrationAssertionReplay.create({
      data: {
        clientId: client.id,
        jti: assertion.jti,
        expiresAt: new Date(assertion.exp * 1000),
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      await recordHermesAudit({
        clientId: client.id,
        requestId,
        action: "hermes.assertion.denied",
        entityType: "integration_client",
        entityId: client.id,
        outcome: "denied",
        reasonCode: "REPLAYED_ASSERTION",
      });
      throw new HermesGatewayError(409, "REPLAYED_ASSERTION");
    }
    throw error;
  }

  await prisma.integrationClient.update({
    where: { id: client.id },
    data: { lastUsedAt: new Date() },
  });

  return {
    client: { id: client.id, clientId: client.clientId, scopes: client.scopes },
    assertion,
    requestId,
  };
}

export async function authorizeHermesRequest(
  request: Request,
  requiredPermission: string,
): Promise<HermesRequestContext> {
  const authenticated = await authenticateHermesClient(request);
  if (!authenticated.client.scopes.includes(requiredPermission)) {
    await recordHermesAudit({
      clientId: authenticated.client.id,
      requestId: authenticated.requestId,
      action: "hermes.authorization.denied",
      entityType: "integration_client",
      entityId: authenticated.client.id,
      outcome: "denied",
      reasonCode: "CLIENT_SCOPE_DENIED",
    });
    throw new HermesGatewayError(403, "FORBIDDEN");
  }

  const link = await prisma.telegramIdentityLink.findFirst({
    where: {
      clientId: authenticated.client.id,
      telegramUserId: authenticated.assertion.telegram_user_id,
      revokedAt: null,
      user: { isActive: true },
    },
    select: {
      id: true,
      user: {
        select: {
          id: true,
          roles: {
            where: { role: { isActive: true } },
            select: {
              role: {
                select: {
                  permissions: {
                    select: { permission: { select: { code: true } } },
                  },
                },
              },
            },
          },
        },
      },
    },
  });
  if (!link) {
    await recordHermesAudit({
      clientId: authenticated.client.id,
      requestId: authenticated.requestId,
      action: "hermes.authorization.denied",
      entityType: "integration_client",
      entityId: authenticated.client.id,
      outcome: "denied",
      reasonCode: "ACCOUNT_NOT_LINKED",
    });
    throw new HermesGatewayError(403, "ACCOUNT_NOT_LINKED");
  }

  const permissions = new Set(
    link.user.roles.flatMap(({ role }) => role.permissions.map(({ permission }) => permission.code)),
  );
  if (!permissions.has(requiredPermission)) {
    await recordHermesAudit({
      clientId: authenticated.client.id,
      actorId: link.user.id,
      requestId: authenticated.requestId,
      action: "hermes.authorization.denied",
      entityType: "integration_client",
      entityId: authenticated.client.id,
      outcome: "denied",
      reasonCode: "USER_PERMISSION_DENIED",
    });
    throw new HermesGatewayError(403, "FORBIDDEN");
  }

  return {
    ...authenticated,
    actor: { id: link.user.id, permissions },
    identityLinkId: link.id,
  };
}

export function assertSameOrigin(request: Request): void {
  const expectedOrigin = process.env.CTIS_PUBLIC_ORIGIN;
  const origin = request.headers.get("origin");
  if (!expectedOrigin || !origin || origin !== expectedOrigin) {
    throw new HermesGatewayError(403, "ORIGIN_DENIED");
  }
}

export function mapGatewayError(error: unknown): { status: number; code: string } {
  return error instanceof HermesGatewayError
    ? { status: error.status, code: error.code }
    : { status: 500, code: "INTERNAL_ERROR" };
}

export function permissionFor(resource: string, operation: string): string {
  const resourcePermissions: Record<string, Record<string, string>> = {
    stakeholder: {
      read: "stakeholders:read",
      create: "stakeholders:create",
      update: "stakeholders:update",
      archive: "stakeholders:archive",
      restore: "stakeholders:restore",
    },
    activity: {
      read: "activities:read",
      create: "activities:create",
      update: "activities:update",
      archive: "activities:archive",
      restore: "activities:restore",
    },
    vm_asset: {
      read: "vm-assets:read",
      create: "vm-assets:create",
      update: "vm-assets:update",
      archive: "vm-assets:archive",
      restore: "vm-assets:restore",
    },
  };
  const permission = resourcePermissions[resource]?.[operation];
  if (!permission) throw new HermesGatewayError(400, "UNSUPPORTED_OPERATION");
  return permission;
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value === "string" || typeof value === "boolean" || typeof value === "number") {
    const serialized = JSON.stringify(value);
    if (serialized === undefined) throw new TypeError("Value cannot be represented as canonical JSON.");
    return serialized;
  }
  if (typeof value !== "object") throw new TypeError("Value cannot be represented as canonical JSON.");
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`)
    .join(",")}}`;
}

export function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}
