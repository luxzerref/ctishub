import { requireServerPermission } from "@/modules/auth/authorization";
import { activityApiError, activityMutationErrorResponse, activityReadError } from "@/modules/activities/http";
import {
  ActivityMutationError,
  parseActivityMutation,
  setActivityArchived,
  updateActivity,
} from "@/modules/activities/mutations";
import { getActivity } from "@/modules/activities/read";

function isValidId(id: string): boolean {
  return /^[A-Za-z0-9_-]{1,64}$/.test(id);
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const authorization = await requireServerPermission("activities:read");
  if (!authorization.ok) {
    return activityApiError(
      authorization.status,
      authorization.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
      authorization.status === 401 ? "Authentication required." : "Permission denied.",
    );
  }
  try {
    const { id } = await context.params;
    if (!isValidId(id)) return activityApiError(400, "VALIDATION_ERROR", "Invalid activity identifier.");
    const [stakeholders, restorePermission] = await Promise.all([
      requireServerPermission("stakeholders:read"),
      requireServerPermission("activities:restore"),
    ]);
    const activity = await getActivity(id, restorePermission.ok, { stakeholders: stakeholders.ok });
    return activity
      ? Response.json({ data: activity })
      : activityApiError(404, "NOT_FOUND", "Activity not found.");
  } catch (error) {
    return activityReadError(error, "Activity detail query");
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const authorization = await requireServerPermission("activities:update");
  if (!authorization.ok) {
    return activityApiError(
      authorization.status,
      authorization.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
      authorization.status === 401 ? "Authentication required." : "Permission denied.",
    );
  }
  const { id } = await context.params;
  if (!isValidId(id)) return activityApiError(400, "VALIDATION_ERROR", "Invalid activity identifier.");

  try {
    const input = parseActivityMutation(await request.json(), true);
    if (input.stakeholderIds?.length) {
      const stakeholderPermission = await requireServerPermission("stakeholders:read");
      if (!stakeholderPermission.ok) {
        return activityApiError(stakeholderPermission.status, "FORBIDDEN", "Stakeholder selection is not allowed.");
      }
    }
    const updated = await updateActivity(id, input, authorization.actor.id);
    return updated ? Response.json({ data: { id } }) : activityApiError(404, "NOT_FOUND", "Activity not found.");
  } catch (error) {
    if (error instanceof ActivityMutationError) {
      return activityApiError(error.status, error.code, "Activity data could not be saved.");
    }
    return activityMutationErrorResponse(error, "Activity update");
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const authorization = await requireServerPermission("activities:archive");
  if (!authorization.ok) {
    return activityApiError(
      authorization.status,
      authorization.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
      authorization.status === 401 ? "Authentication required." : "Permission denied.",
    );
  }
  const { id } = await context.params;
  if (!isValidId(id)) return activityApiError(400, "VALIDATION_ERROR", "Invalid activity identifier.");
  try {
    const archived = await setActivityArchived(id, true, authorization.actor.id);
    return archived ? Response.json({ data: { id, archived: true } }) : activityApiError(404, "NOT_FOUND", "Activity not found.");
  } catch (error) {
    return activityMutationErrorResponse(error, "Activity archive");
  }
}
