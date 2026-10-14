import { NextResponse } from "next/server";

import { requireServerPermission } from "@/modules/auth/authorization";
import { stakeholderApiError } from "@/modules/stakeholders/http";
import { getStakeholderActivities } from "@/modules/stakeholders/read";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const authorization = await requireServerPermission("stakeholder-activity:read");
    if (!authorization.ok) {
      const status = authorization.status;
      return stakeholderApiError(status, status === 401 ? "UNAUTHORIZED" : "FORBIDDEN", "Activity history access is not allowed.");
    }
    const { id } = await context.params;
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) {
      return stakeholderApiError(404, "NOT_FOUND", "Stakeholder not found.");
    }
    const activities = await getStakeholderActivities(id);
    if (!activities) return stakeholderApiError(404, "NOT_FOUND", "Stakeholder not found.");
    return NextResponse.json({ data: activities });
  } catch (error) {
    console.error("Stakeholder activity query failed.", { errorName: error instanceof Error ? error.name : "UnknownError" });
    return stakeholderApiError(500, "INTERNAL_ERROR", "Activity history could not be loaded.");
  }
}
