import { NextResponse } from "next/server";

import { requireServerPermission } from "@/modules/auth/authorization";
import { stakeholderApiError } from "@/modules/stakeholders/http";
import { listStakeholderSectors } from "@/modules/stakeholders/read";

export async function GET() {
  try {
    const authorization = await requireServerPermission("stakeholders:read");
    if (!authorization.ok) {
      return stakeholderApiError(
        authorization.status,
        authorization.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
        authorization.status === 401 ? "Authentication required." : "Permission denied.",
      );
    }

    return NextResponse.json({ data: await listStakeholderSectors() });
  } catch (error) {
    console.error("Stakeholder sector list query failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return stakeholderApiError(500, "INTERNAL_ERROR", "Sectors could not be loaded.");
  }
}
