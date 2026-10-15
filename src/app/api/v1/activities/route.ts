import { NextResponse, type NextRequest } from "next/server";

import { requireServerPermission } from "@/modules/auth/authorization";
import { activityApiError, activityMutationErrorResponse } from "@/modules/activities/http";
import { createActivity, parseActivityMutation, ActivityMutationError } from "@/modules/activities/mutations";
import {
  ActivityQueryError,
  listActivities,
  parseActivityListQuery,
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
    const query = parseActivityListQuery(request.nextUrl.searchParams);
    if (query.stakeholderId) {
      const stakeholderPermission = await requireServerPermission("stakeholders:read");
      if (!stakeholderPermission.ok) {
        return activityApiError(
          stakeholderPermission.status,
          stakeholderPermission.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
          "Stakeholder filter access is not allowed.",
        );
      }
    }
    if (query.includeArchived) {
      const restorePermission = await requireServerPermission("activities:restore");
      if (!restorePermission.ok) {
        return activityApiError(
          restorePermission.status,
          restorePermission.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
          "Archived records are restricted.",
        );
      }
    }
    const stakeholders = await requireServerPermission("stakeholders:read");
    return NextResponse.json(await listActivities(query, { stakeholders: stakeholders.ok }));
  } catch (error) {
    if (error instanceof ActivityQueryError) {
      return activityApiError(400, "VALIDATION_ERROR", `Invalid ${error.field} query parameter.`);
    }
    console.error("Activity list query failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return activityApiError(500, "INTERNAL_ERROR", "Activities could not be loaded.");
  }
}

export async function POST(request: Request) {
  const authorization = await requireServerPermission("activities:create");
  if (!authorization.ok) {
    return activityApiError(
      authorization.status,
      authorization.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
      authorization.status === 401 ? "Authentication required." : "Permission denied.",
    );
  }

  try {
    const input = parseActivityMutation(await request.json());
    if (input.stakeholderIds?.length) {
      const stakeholderPermission = await requireServerPermission("stakeholders:read");
      if (!stakeholderPermission.ok) {
        return activityApiError(stakeholderPermission.status, "FORBIDDEN", "Stakeholder selection is not allowed.");
      }
    }
    const id = await createActivity(input, authorization.actor.id);
    return NextResponse.json({ data: { id } }, { status: 201 });
  } catch (error) {
    if (error instanceof ActivityMutationError) {
      return activityApiError(error.status, error.code, "Activity data could not be saved.");
    }
    return activityMutationErrorResponse(error, "Activity create");
  }
}
