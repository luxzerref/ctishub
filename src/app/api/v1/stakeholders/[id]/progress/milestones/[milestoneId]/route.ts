import { NextResponse } from "next/server";

import { requireServerPermission } from "@/modules/auth/authorization";
import { stakeholderApiError, stakeholderMutationErrorResponse } from "@/modules/stakeholders/http";
import {
  parseMilestoneInput,
  updateStakeholderMilestone,
} from "@/modules/stakeholders/domain-mutations";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; milestoneId: string }> },
) {
  const authorization = await requireServerPermission("stakeholder-progress:update");
  if (!authorization.ok) {
    return stakeholderApiError(
      authorization.status,
      authorization.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
      authorization.status === 401 ? "Authentication required." : "Permission denied.",
    );
  }
  const { id, milestoneId } = await context.params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id) || !/^[A-Za-z0-9_-]{1,64}$/.test(milestoneId)) {
    return stakeholderApiError(404, "NOT_FOUND", "Stakeholder milestone not found.");
  }
  try {
    const updated = await updateStakeholderMilestone(
      id,
      milestoneId,
      parseMilestoneInput(await request.json(), true),
      authorization.actor.id,
    );
    if (!updated) return stakeholderApiError(404, "NOT_FOUND", "Stakeholder milestone not found.");
    return NextResponse.json({ data: { id: milestoneId } });
  } catch (error) {
    return stakeholderMutationErrorResponse(error, "Stakeholder milestone update");
  }
}
