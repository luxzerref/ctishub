import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";

import { requireServerPermission } from "@/modules/auth/authorization";
import {
  infrastructureApiError,
  permissionError,
  servicePermissionError,
} from "@/modules/infrastructure/http";
import { isVmCredentialTransportEnabled } from "@/modules/infrastructure/vm-credentials/access";
import { LocalFileKeyProvider } from "@/modules/infrastructure/vm-credentials/local-key-provider";
import {
  parseVmCredentialInput,
  rotateVmCredential,
  VmCredentialMutationError,
} from "@/modules/infrastructure/vm-credentials/mutations";

export async function PATCH(
  request: Request,
  context: {
    params: Promise<{ id: string; credentialId: string }>;
  },
) {
  const authorization = await requireServerPermission("vm-credentials:set");
  if (!authorization.ok) return permissionError(authorization.status);
  if (!isVmCredentialTransportEnabled(request)) {
    return infrastructureApiError(
      503,
      "SECURE_TRANSPORT_REQUIRED",
      "Credential changes are disabled without verified secure transport.",
    );
  }
  const { id, credentialId } = await context.params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id) || !/^[A-Za-z0-9_-]{1,64}$/.test(credentialId)) {
    return infrastructureApiError(400, "VALIDATION_ERROR", "Invalid VM credential identifier.");
  }
  try {
    const input = parseVmCredentialInput(await request.json());
    const updated = await rotateVmCredential(
      id,
      credentialId,
      input,
      authorization.actor.id,
      LocalFileKeyProvider.fromEnvironment(),
    );
    if (!updated) return infrastructureApiError(404, "NOT_FOUND", "VM credential not found.");
    return NextResponse.json({ data: { id: credentialId } });
  } catch (error) {
    const authorizationError = servicePermissionError(error);
    if (authorizationError) return authorizationError;
    if (error instanceof VmCredentialMutationError) {
      return infrastructureApiError(400, error.code, "VM credential data is invalid.");
    }
    if (error instanceof SyntaxError) {
      return infrastructureApiError(400, "INVALID_BODY", "Request body must be valid JSON.");
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return infrastructureApiError(
        409,
        "CONFLICT",
        "A credential with this label already exists for the VM.",
      );
    }
    console.error("VM credential rotation failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return infrastructureApiError(
      503,
      "CREDENTIAL_STORAGE_UNAVAILABLE",
      "Credential storage is unavailable.",
    );
  }
}
