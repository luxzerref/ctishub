import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { requireServerPermission, UserPermissionDeniedError } from "@/modules/auth/authorization";
import { IntegrationActorDeniedError } from "@/modules/auth/integration-context";

import { ActivityMutationError } from "@/modules/activities/mutations";
import { ActivityQueryError } from "@/modules/activities/read";
import { recordHermesAudit } from "@/modules/integrations/hermes/audit";
import {
  authorizeHermesRequest,
  assertHermesGatewayAvailable,
  assertSameOrigin,
  HermesGatewayError,
  type HermesRequestContext,
} from "@/modules/integrations/hermes/gateway";
import { VmAssetInputError } from "@/modules/infrastructure/vm-assets/contract";
import { VmAssetVersionConflictError } from "@/modules/infrastructure/vm-assets/mutations";
import { VmAuthorizationError } from "@/modules/infrastructure/authorization";
import { StakeholderMutationError } from "@/modules/stakeholders/mutations";
import { StakeholderQueryError } from "@/modules/stakeholders/read";

const safeMessages: Record<string, string> = {
  INTEGRATION_DISABLED: "Hermes integration is disabled.",
  INTEGRATION_NOT_CONFIGURED: "Hermes integration is not configured.",
  UNAUTHORIZED: "Integration authentication failed.",
  INVALID_ASSERTION: "Telegram identity assertion is invalid.",
  ASSERTION_EXPIRED: "Telegram identity assertion has expired.",
  REPLAYED_ASSERTION: "Telegram identity assertion has already been used.",
  ACCOUNT_NOT_LINKED: "Telegram account is not linked to an active CTIS account.",
  FORBIDDEN: "The linked CTIS account is not authorized.",
  ORIGIN_DENIED: "Request origin is not allowed.",
  NOT_FOUND: "Resource was not found.",
  CONFLICT: "The request conflicts with the current resource state.",
  VERSION_CONFLICT: "The resource changed after the preview was created.",
  INVALID_BODY: "Request body is invalid.",
  INVALID_FIELD: "A request field is invalid.",
  INVALID_QUERY: "A query parameter is invalid.",
  IDEMPOTENCY_CONFLICT: "The idempotency key was already used for another request.",
  DRAFT_EXPIRED: "The mutation draft has expired.",
  DRAFT_CANCELLED: "The mutation draft is not pending.",
  INVALID_CONFIRMATION: "The confirmation event does not match the pending draft.",
  UNSUPPORTED_OPERATION: "The requested operation is not supported.",
  POLICY_BLOCKED: "This operation is blocked pending policy approval.",
  CALLBACK_BINDING_UNVERIFIED: "Telegram callback verification is not available.",
};

export function hermesApiError(status: number, code: string, requestId: string = randomUUID()) {
  return NextResponse.json(
    {
      error: {
        code,
        message: safeMessages[code] ?? "The integration request could not be completed.",
        request_id: requestId,
      },
    },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function handleHermesError(
  error: unknown,
  input?: {
    requestId?: string;
    clientId?: string;
    actorId?: string;
    action?: string;
    context?: HermesRequestContext;
  },
) {
  const normalizedError =
    error instanceof UserPermissionDeniedError ||
    error instanceof IntegrationActorDeniedError ||
    error instanceof VmAuthorizationError
      ? new HermesGatewayError(403, "FORBIDDEN")
      : error instanceof StakeholderMutationError || error instanceof ActivityMutationError
      ? new HermesGatewayError(error.status, error.code)
      : error instanceof VmAssetInputError
        ? new HermesGatewayError(400, error.code)
        : error instanceof VmAssetVersionConflictError
          ? new HermesGatewayError(409, "VERSION_CONFLICT")
          : error instanceof StakeholderQueryError || error instanceof ActivityQueryError
            ? new HermesGatewayError(400, "INVALID_QUERY")
            : error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002"
              ? new HermesGatewayError(409, "CONFLICT")
              : error instanceof SyntaxError
                ? new HermesGatewayError(400, "INVALID_BODY")
                : error;
  const requestId = input?.requestId ?? randomUUID();
  const context = input?.context;
  const status = normalizedError instanceof HermesGatewayError ? normalizedError.status : 500;
  const code = normalizedError instanceof HermesGatewayError ? normalizedError.code : "INTERNAL_ERROR";
  if (status >= 400 && status < 500 && input?.action) {
    await recordHermesAudit({
      clientId: context?.client.id ?? input?.clientId,
      actorId: context?.actor.id ?? input?.actorId,
      requestId,
      action: `${input.action}.denied`,
      entityType: "hermes_gateway",
      entityId: "request",
      outcome: "denied",
      reasonCode: code,
    });
  }
  if (status === 500) {
    console.error("Hermes gateway request failed.", {
      requestId,
      errorName: normalizedError instanceof Error ? normalizedError.name : "UnknownError",
    });
  }
  return hermesApiError(status, code, requestId);
}

export async function hermesApi(
  request: Request,
  requiredPermission: string,
  action: string,
  handler: (context: HermesRequestContext) => Promise<unknown>,
) {
  let context: HermesRequestContext | undefined;
  try {
    context = await authorizeHermesRequest(request, requiredPermission);
    const data = await handler(context);
    const response = NextResponse.json(
      { data },
      { headers: { "Cache-Control": "no-store" } },
    );
    await recordHermesAudit({
      clientId: context.client.id,
      actorId: context.actor.id,
      requestId: context.requestId,
      action,
      entityType: "hermes_gateway",
      entityId: "request",
      outcome: "succeeded",
    });
    return response;
  } catch (error) {
    return handleHermesError(error, {
      requestId: context?.requestId,
      action,
      context,
    });
  }
}

export async function hermesSessionApi(
  request: Request,
  requiredPermission: string,
  action: string,
  handler: (userId: string) => Promise<unknown>,
) {
  const requestId = randomUUID();
  let actorId: string | undefined;
  try {
    assertSameOrigin(request);
    assertHermesGatewayAvailable(request);
    const authorization = await requireServerPermission(requiredPermission);
    if (!authorization.ok) {
      throw new HermesGatewayError(
        authorization.status,
        authorization.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
      );
    }
    actorId = authorization.actor.id;
    const data = await handler(actorId);
    return NextResponse.json({ data }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleHermesError(error, { requestId, actorId, action });
  }
}

export async function hermesSessionReadApi(
  request: Request,
  requiredPermission: string,
  action: string,
  handler: (userId: string) => Promise<unknown>,
) {
  const requestId = randomUUID();
  let actorId: string | undefined;
  try {
    assertHermesGatewayAvailable(request);
    if (request.headers.has("origin")) assertSameOrigin(request);
    const authorization = await requireServerPermission(requiredPermission);
    if (!authorization.ok) {
      throw new HermesGatewayError(
        authorization.status,
        authorization.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
      );
    }
    actorId = authorization.actor.id;
    const data = await handler(actorId);
    return NextResponse.json({ data }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleHermesError(error, { requestId, actorId, action });
  }
}

export async function readHermesJson(request: Request): Promise<unknown> {
  const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (contentType !== "application/json" || contentLength > 32_768) {
    throw new HermesGatewayError(400, "INVALID_BODY");
  }
  const body = await request.text();
  if (Buffer.byteLength(body, "utf8") > 32_768) throw new HermesGatewayError(400, "INVALID_BODY");
  try {
    return JSON.parse(body) as unknown;
  } catch {
    throw new HermesGatewayError(400, "INVALID_BODY");
  }
}
