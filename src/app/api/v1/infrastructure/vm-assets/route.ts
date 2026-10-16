import { Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";

import { requireServerPermission } from "@/modules/auth/authorization";
import {
  infrastructureApiError,
  permissionError,
  servicePermissionError,
} from "@/modules/infrastructure/http";
import {
  parseVmAssetListQuery,
  parseVmAssetMutation,
  VmAssetInputError,
} from "@/modules/infrastructure/vm-assets/contract";
import { createVmAsset } from "@/modules/infrastructure/vm-assets/mutations";
import { listVmAssets } from "@/modules/infrastructure/vm-assets/read";

export async function GET(request: NextRequest) {
  const authorization = await requireServerPermission("vm-assets:read");
  if (!authorization.ok) return permissionError(authorization.status);

  try {
    const query = parseVmAssetListQuery(request.nextUrl.searchParams);
    const includeArchived = request.nextUrl.searchParams.get("include_archived") === "true";
    if (includeArchived) {
      const archiveAuthorization = await requireServerPermission("vm-assets:restore");
      if (!archiveAuthorization.ok) return permissionError(archiveAuthorization.status);
    }
    return NextResponse.json(await listVmAssets(query, includeArchived));
  } catch (error) {
    const authorizationError = servicePermissionError(error);
    if (authorizationError) return authorizationError;
    if (error instanceof VmAssetInputError) {
      return infrastructureApiError(400, error.code, "Invalid VM inventory query.");
    }
    console.error("VM asset list failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return infrastructureApiError(500, "INTERNAL_ERROR", "VM assets could not be loaded.");
  }
}

export async function POST(request: Request) {
  const authorization = await requireServerPermission("vm-assets:create");
  if (!authorization.ok) return permissionError(authorization.status);

  try {
    const input = parseVmAssetMutation(await request.json());
    const id = await createVmAsset(input, authorization.actor.id);
    return NextResponse.json({ data: { id } }, { status: 201 });
  } catch (error) {
    if (error instanceof VmAssetInputError) {
      return infrastructureApiError(400, error.code, "VM asset data is invalid.");
    }
    if (error instanceof SyntaxError) {
      return infrastructureApiError(400, "INVALID_BODY", "Request body must be valid JSON.");
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return infrastructureApiError(409, "CONFLICT", "The VM asset code already exists.");
    }
    console.error("VM asset create failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return infrastructureApiError(500, "INTERNAL_ERROR", "VM asset could not be created.");
  }
}
