import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { requireServerPermission } from "@/modules/auth/authorization";
import { stakeholderApiError } from "@/modules/stakeholders/http";
import {
  logoMutationIsSameOrigin,
  readStakeholderLogoBytes,
  StakeholderLogoValidationError,
} from "@/modules/stakeholders/logo-validation";
import { deleteStakeholderLogo, saveStakeholderLogo } from "@/modules/stakeholders/logo-storage";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };
const validId = /^[A-Za-z0-9_-]{1,64}$/;

function denied(status: 401 | 403) {
  return stakeholderApiError(
    status,
    status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
    status === 401 ? "Authentication required." : "Permission denied.",
  );
}

export async function GET(_request: Request, context: Context) {
  const authorization = await requireServerPermission("stakeholders:read");
  if (!authorization.ok) return denied(authorization.status);
  const { id } = await context.params;
  if (!validId.test(id)) return stakeholderApiError(400, "VALIDATION_ERROR", "Invalid stakeholder identifier.");

  try {
    const stakeholder = await prisma.stakeholder.findUnique({
      where: { id },
      select: {
        archivedAt: true,
        logo: { select: { mimeType: true, bytes: true } },
      },
    });
    if (!stakeholder) return stakeholderApiError(404, "NOT_FOUND", "Stakeholder not found.");
    if (stakeholder.archivedAt) {
      const restore = await requireServerPermission("stakeholders:restore");
      if (!restore.ok) return denied(restore.status);
    }
    if (!stakeholder.logo) return stakeholderApiError(404, "LOGO_NOT_FOUND", "Logo not found.");

    const image = Uint8Array.from(stakeholder.logo.bytes);
    return new NextResponse(new Blob([image], { type: "image/png" }), {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Content-Length": String(image.byteLength),
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "Content-Disposition": 'inline; filename="stakeholder-logo.png"',
      },
    });
  } catch (error) {
    console.error("Stakeholder logo read failed.", { errorName: error instanceof Error ? error.name : "UnknownError" });
    return stakeholderApiError(500, "INTERNAL_ERROR", "Logo could not be loaded.");
  }
}

export async function PUT(request: Request, context: Context) {
  const authorization = await requireServerPermission("stakeholders:update");
  if (!authorization.ok) return denied(authorization.status);
  const { id } = await context.params;
  if (!validId.test(id)) return stakeholderApiError(400, "VALIDATION_ERROR", "Invalid stakeholder identifier.");
  if (!logoMutationIsSameOrigin(request)) {
    return stakeholderApiError(403, "INVALID_ORIGIN", "Cross-origin logo updates are not allowed.");
  }
  if (request.headers.get("content-type")?.toLowerCase() !== "image/png") {
    return stakeholderApiError(415, "INVALID_LOGO_TYPE", "Only PNG images are allowed.");
  }

  try {
    const bytes = await readStakeholderLogoBytes(request);
    const saved = await saveStakeholderLogo(id, bytes, authorization.actor.id);
    if (!saved) return stakeholderApiError(404, "NOT_FOUND", "Stakeholder not found or archived.");
    return NextResponse.json({ data: { id, logo_url: `/api/v1/stakeholders/${encodeURIComponent(id)}/logo?v=${Date.now()}` } }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof StakeholderLogoValidationError) {
      return stakeholderApiError(error.status, error.code, "Logo PNG must be valid and at most 512 KB / 1024 px.");
    }
    console.error("Stakeholder logo update failed.", { errorName: error instanceof Error ? error.name : "UnknownError" });
    return stakeholderApiError(500, "INTERNAL_ERROR", "Logo could not be saved.");
  }
}

export async function DELETE(request: Request, context: Context) {
  const authorization = await requireServerPermission("stakeholders:update");
  if (!authorization.ok) return denied(authorization.status);
  const { id } = await context.params;
  if (!validId.test(id)) return stakeholderApiError(400, "VALIDATION_ERROR", "Invalid stakeholder identifier.");
  if (!logoMutationIsSameOrigin(request)) {
    return stakeholderApiError(403, "INVALID_ORIGIN", "Cross-origin logo updates are not allowed.");
  }

  try {
    const deleted = await deleteStakeholderLogo(id, authorization.actor.id);
    if (!deleted) return stakeholderApiError(404, "NOT_FOUND", "Stakeholder not found or archived.");
    return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Stakeholder logo deletion failed.", { errorName: error instanceof Error ? error.name : "UnknownError" });
    return stakeholderApiError(500, "INTERNAL_ERROR", "Logo could not be removed.");
  }
}
