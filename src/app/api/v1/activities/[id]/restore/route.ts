import { requireServerPermission } from "@/modules/auth/authorization";
import { activityApiError, activityMutationErrorResponse } from "@/modules/activities/http";
import { setActivityArchived } from "@/modules/activities/mutations";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const authorization = await requireServerPermission("activities:restore");
  if (!authorization.ok) {
    return activityApiError(
      authorization.status,
      authorization.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
      authorization.status === 401 ? "Authentication required." : "Permission denied.",
    );
  }
  const { id } = await context.params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) {
    return activityApiError(400, "VALIDATION_ERROR", "Invalid activity identifier.");
  }
  try {
    const restored = await setActivityArchived(id, false, authorization.actor.id);
    return restored
      ? Response.json({ data: { id, archived: false } })
      : activityApiError(404, "NOT_FOUND", "Activity not found.");
  } catch (error) {
    return activityMutationErrorResponse(error, "Activity restore");
  }
}
