import { NextResponse, type NextRequest } from "next/server";

import { requireServerPermission } from "@/modules/auth/authorization";
import { stakeholderApiError } from "@/modules/stakeholders/http";
import {
  listStakeholders,
  parseStakeholderListQuery,
  StakeholderQueryError,
} from "@/modules/stakeholders/read";

export async function GET(request: NextRequest) {
  try {
    const authorization = await requireServerPermission("stakeholders:read");
    if (!authorization.ok) {
      return stakeholderApiError(
        authorization.status,
        authorization.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
        authorization.status === 401 ? "Authentication required." : "Permission denied.",
      );
    }

    const query = parseStakeholderListQuery(request.nextUrl.searchParams);
    return NextResponse.json(await listStakeholders(query));
  } catch (error) {
    if (error instanceof StakeholderQueryError) {
      return stakeholderApiError(400, "VALIDATION_ERROR", `Invalid ${error.field} query parameter.`);
    }
    console.error("Stakeholder list query failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return stakeholderApiError(500, "INTERNAL_ERROR", "Stakeholders could not be loaded.");
  }
}
