import { NextResponse, type NextRequest } from "next/server";

import { requireServerPermission } from "@/modules/auth/authorization";
import { activityApiError } from "@/modules/activities/http";
import {
  ActivityQueryError,
  listCalendarActivities,
  parseActivityCalendarQuery,
} from "@/modules/activities/read";

export async function GET(request: NextRequest) {
  const authorization = await requireServerPermission("activities:read");
  if (!authorization.ok) {
    return activityApiError(
      authorization.status,
      authorization.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
      authorization.status === 401 ? "Authentication required." : "Permission denied.",
    );
  }
  try {
    const filters = parseActivityCalendarQuery(request.nextUrl.searchParams);
    if (filters.stakeholderId) {
      const stakeholderPermission = await requireServerPermission("stakeholders:read");
      if (!stakeholderPermission.ok) {
        return activityApiError(
          stakeholderPermission.status,
          stakeholderPermission.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
          "Stakeholder filter access is not allowed.",
        );
      }
    }
    const stakeholders = await requireServerPermission("stakeholders:read");
    return NextResponse.json({
      data: await listCalendarActivities(filters, { stakeholders: stakeholders.ok }),
    });
  } catch (error) {
    if (error instanceof ActivityQueryError) {
      return activityApiError(400, "VALIDATION_ERROR", `Invalid ${error.field} query parameter.`);
    }
    console.error("Activity calendar query failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return activityApiError(500, "INTERNAL_ERROR", "Calendar activities could not be loaded.");
  }
}
