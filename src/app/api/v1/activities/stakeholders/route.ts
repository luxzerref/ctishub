import { NextRequest, NextResponse } from "next/server";

import { requireServerPermission } from "@/modules/auth/authorization";
import { activityApiError } from "@/modules/activities/http";
import { searchActivityStakeholders } from "@/modules/activities/read";

export async function GET(request: NextRequest) {
  const authorization = await requireServerPermission("stakeholders:read");
  if (!authorization.ok) {
    return activityApiError(
      authorization.status,
      authorization.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
      authorization.status === 401 ? "Authentication required." : "Permission denied.",
    );
  }
  const search = request.nextUrl.searchParams.get("search") ?? "";
  if (search.length > 160) {
    return activityApiError(400, "VALIDATION_ERROR", "Invalid search query.");
  }
  try {
    return NextResponse.json({ data: await searchActivityStakeholders(search.trim()) });
  } catch (error) {
    console.error("Activity stakeholder lookup failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return activityApiError(500, "INTERNAL_ERROR", "Stakeholders could not be loaded.");
  }
}
