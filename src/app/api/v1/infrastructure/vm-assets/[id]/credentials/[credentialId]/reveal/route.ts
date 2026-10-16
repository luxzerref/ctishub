import { NextResponse } from "next/server";

import { requireServerPermission } from "@/modules/auth/authorization";
import {
  infrastructureApiError,
  permissionError,
  servicePermissionError,
} from "@/modules/infrastructure/http";
import {
  isVmCredentialTransportEnabled,
  verifyVmCredentialReauthentication,
} from "@/modules/infrastructure/vm-credentials/access";
import { LocalFileKeyProvider } from "@/modules/infrastructure/vm-credentials/local-key-provider";
import {
  auditVmCredentialRevealAttempt,
  auditVmCredentialReauthenticationFailure,
  revealVmCredential,
} from "@/modules/infrastructure/vm-credentials/mutations";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; credentialId: string }> },
) {
  const authorization = await requireServerPermission("vm-credentials:reveal");
  if (!authorization.ok) return permissionError(authorization.status);
  if (!isVmCredentialTransportEnabled(request)) {
    return infrastructureApiError(
      503,
      "SECURE_TRANSPORT_REQUIRED",
      "Credential reveal is disabled without verified secure transport.",
    );
  }
  const { id, credentialId } = await context.params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id) || !/^[A-Za-z0-9_-]{1,64}$/.test(credentialId)) {
    return infrastructureApiError(400, "VALIDATION_ERROR", "Invalid VM credential identifier.");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return infrastructureApiError(400, "INVALID_BODY", "Request body must be valid JSON.");
  }
  if (
    typeof body !== "object" ||
    body === null ||
    Array.isArray(body) ||
    Object.keys(body).some((key) => key !== "reauth_password") ||
    typeof (body as Record<string, unknown>).reauth_password !== "string"
  ) {
    return infrastructureApiError(400, "INVALID_BODY", "Reauthentication is required.");
  }
  const reauthenticated = await verifyVmCredentialReauthentication(
    authorization.actor.id,
    (body as Record<string, unknown>).reauth_password,
  );
  if (!reauthenticated) {
    try {
      await auditVmCredentialReauthenticationFailure(id, credentialId, authorization.actor.id);
    } catch (error) {
      console.error("VM credential denial audit failed.", {
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      return infrastructureApiError(500, "AUDIT_UNAVAILABLE", "Credential reveal was denied.");
    }
    return infrastructureApiError(
      403,
      "REAUTHENTICATION_REQUIRED",
      "Recent authentication could not be verified.",
    );
  }

  try {
    await auditVmCredentialRevealAttempt(id, credentialId, authorization.actor.id);
    const keyProvider = LocalFileKeyProvider.fromEnvironment();
    const password = await revealVmCredential(
      id,
      credentialId,
      authorization.actor.id,
      keyProvider,
    );
    if (password === null)
      return infrastructureApiError(404, "NOT_FOUND", "VM credential not found.");
    return NextResponse.json(
      { data: { password } },
      { headers: { "Cache-Control": "private, no-store", Pragma: "no-cache" } },
    );
  } catch (error) {
    const authorizationError = servicePermissionError(error);
    if (authorizationError) return authorizationError;
    console.error("VM credential reveal failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    if (error instanceof Error && error.name === "LocalKeyProviderError") {
      return infrastructureApiError(
        503,
        "CREDENTIAL_STORAGE_UNAVAILABLE",
        "Credential storage is unavailable.",
      );
    }
    return infrastructureApiError(
      503,
      "CREDENTIAL_UNAVAILABLE",
      "VM credential could not be revealed.",
    );
  }
}
