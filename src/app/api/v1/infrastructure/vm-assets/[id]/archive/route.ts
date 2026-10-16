import { NextResponse } from "next/server";

import { requireServerPermission } from "@/modules/auth/authorization";
import {
  infrastructureApiError,
  permissionError,
  servicePermissionError,
} from "@/modules/infrastructure/http";
import { setVmAssetArchived } from "@/modules/infrastructure/vm-assets/mutations";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const authorization = await requireServerPermission("vm-assets:archive");
  if (!authorization.ok) return permissionError(authorization.status);
  const { id } = await context.params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) {
    return infrastructureApiError(400, "VALIDATION_ERROR", "Invalid VM asset identifier.");
  }
  try {
    if (!(await setVmAssetArchived(id, true, authorization.actor.id))) {
      return infrastructureApiError(404, "NOT_FOUND", "VM asset not found.");
    }
    return NextResponse.json({ data: { id, archived: true } });
  } catch (error) {
    const authorizationError = servicePermissionError(error);
    if (authorizationError) return authorizationError;
    console.error("VM asset archive failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return infrastructureApiError(500, "INTERNAL_ERROR", "VM asset could not be archived.");
  }
}
