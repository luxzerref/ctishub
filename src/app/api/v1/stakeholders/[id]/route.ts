import { NextResponse } from "next/server";

import { requireServerPermission } from "@/modules/auth/authorization";
import { stakeholderApiError } from "@/modules/stakeholders/http";
import { getStakeholderOverview } from "@/modules/stakeholders/read";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const authorization = await requireServerPermission("stakeholders:read");
    if (!authorization.ok) {
      return stakeholderApiError(
        authorization.status,
        authorization.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
        authorization.status === 401 ? "Authentication required." : "Permission denied.",
      );
    }

    const { id } = await context.params;
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) {
      return stakeholderApiError(400, "VALIDATION_ERROR", "Invalid stakeholder identifier.");
    }

    const csirtAuthorization = await requireServerPermission("stakeholder-csirt:read");
    if (!csirtAuthorization.ok && csirtAuthorization.status === 401) {
      return stakeholderApiError(401, "UNAUTHORIZED", "Authentication required.");
    }
    const stakeholder = await getStakeholderOverview(id, { csirt: csirtAuthorization.ok });
    if (!stakeholder) {
      return stakeholderApiError(404, "NOT_FOUND", "Stakeholder not found.");
    }

    return NextResponse.json({ data: stakeholder });
  } catch (error) {
    console.error("Stakeholder detail query failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return stakeholderApiError(500, "INTERNAL_ERROR", "Stakeholder could not be loaded.");
  }
}
