import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";

import { requireServerPermission } from "@/modules/auth/authorization";
import {
  infrastructureApiError,
  permissionError,
  servicePermissionError,
} from "@/modules/infrastructure/http";
import {
  parseVmAssetMutation,
  VmAssetInputError,
} from "@/modules/infrastructure/vm-assets/contract";
import { updateVmAsset } from "@/modules/infrastructure/vm-assets/mutations";
import { getVmAsset } from "@/modules/infrastructure/vm-assets/read";

function validId(id: string): boolean {
  return /^[A-Za-z0-9_-]{1,64}$/.test(id);
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const authorization = await requireServerPermission("vm-assets:read");
  if (!authorization.ok) return permissionError(authorization.status);
  const { id } = await context.params;
  if (!validId(id))
    return infrastructureApiError(400, "VALIDATION_ERROR", "Invalid VM asset identifier.");

  try {
    const vmAsset = await getVmAsset(id);
    if (!vmAsset) return infrastructureApiError(404, "NOT_FOUND", "VM asset not found.");
    return NextResponse.json({ data: vmAsset });
  } catch (error) {
    console.error("VM asset detail failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return infrastructureApiError(500, "INTERNAL_ERROR", "VM asset could not be loaded.");
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const authorization = await requireServerPermission("vm-assets:update");
  if (!authorization.ok) return permissionError(authorization.status);
  const { id } = await context.params;
  if (!validId(id))
    return infrastructureApiError(400, "VALIDATION_ERROR", "Invalid VM asset identifier.");

  try {
    const input = parseVmAssetMutation(await request.json(), true);
    const updated = await updateVmAsset(id, input, authorization.actor.id);
    if (!updated) return infrastructureApiError(404, "NOT_FOUND", "VM asset not found.");
    return NextResponse.json({ data: { id } });
  } catch (error) {
    const authorizationError = servicePermissionError(error);
    if (authorizationError) return authorizationError;
    if (error instanceof VmAssetInputError) {
      return infrastructureApiError(400, error.code, "VM asset data is invalid.");
    }
    if (error instanceof SyntaxError) {
      return infrastructureApiError(400, "INVALID_BODY", "Request body must be valid JSON.");
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return infrastructureApiError(409, "CONFLICT", "The VM asset code already exists.");
    }
    console.error("VM asset update failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return infrastructureApiError(500, "INTERNAL_ERROR", "VM asset could not be updated.");
  }
}
