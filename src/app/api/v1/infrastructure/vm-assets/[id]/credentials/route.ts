import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";

import { requireServerPermission } from "@/modules/auth/authorization";
import {
  infrastructureApiError,
  permissionError,
  servicePermissionError,
} from "@/modules/infrastructure/http";
import { prisma } from "@/lib/prisma";
import { isVmCredentialTransportEnabled } from "@/modules/infrastructure/vm-credentials/access";
import { LocalFileKeyProvider } from "@/modules/infrastructure/vm-credentials/local-key-provider";
import {
  createVmCredential,
  parseVmCredentialInput,
  VmCredentialMutationError,
} from "@/modules/infrastructure/vm-credentials/mutations";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const authorization = await requireServerPermission("vm-credentials:read");
  if (!authorization.ok) return permissionError(authorization.status);
  const { id } = await context.params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) {
    return infrastructureApiError(400, "VALIDATION_ERROR", "Invalid VM asset identifier.");
  }
  try {
    const credentials = await prisma.vmCredential.findMany({
      where: { vmAssetId: id },
      orderBy: { createdAt: "desc" },
      select: { id: true, label: true, username: true, createdAt: true, updatedAt: true },
    });
    return NextResponse.json({ data: credentials });
  } catch (error) {
    console.error("VM credential metadata list failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return infrastructureApiError(500, "INTERNAL_ERROR", "VM credentials could not be loaded.");
  }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const authorization = await requireServerPermission("vm-credentials:set");
  if (!authorization.ok) return permissionError(authorization.status);
  if (!isVmCredentialTransportEnabled(request)) {
    return infrastructureApiError(
      503,
      "SECURE_TRANSPORT_REQUIRED",
      "Credential changes are disabled without verified secure transport.",
    );
  }
  const { id } = await context.params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) {
    return infrastructureApiError(400, "VALIDATION_ERROR", "Invalid VM asset identifier.");
  }

  try {
    const input = parseVmCredentialInput(await request.json());
    const keyProvider = LocalFileKeyProvider.fromEnvironment();
    const credentialId = await createVmCredential(id, input, authorization.actor.id, keyProvider);
    return NextResponse.json({ data: { id: credentialId } }, { status: 201 });
  } catch (error) {
    const authorizationError = servicePermissionError(error);
    if (authorizationError) return authorizationError;
    if (error instanceof VmCredentialMutationError) {
      const status = error.code === "VM_ASSET_NOT_FOUND" ? 404 : 400;
      return infrastructureApiError(status, error.code, "VM credential could not be saved.");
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
    console.error("VM credential set failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return infrastructureApiError(
      503,
      "CREDENTIAL_STORAGE_UNAVAILABLE",
      "Credential storage is unavailable.",
    );
  }
}
