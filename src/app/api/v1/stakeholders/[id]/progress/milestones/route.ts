import { NextResponse } from "next/server";

import { requireServerPermission } from "@/modules/auth/authorization";
import { stakeholderApiError, stakeholderMutationErrorResponse } from "@/modules/stakeholders/http";
import {
  createStakeholderMilestone,
  parseMilestoneInput,
} from "@/modules/stakeholders/domain-mutations";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const authorization = await requireServerPermission("stakeholder-progress:update");
  if (!authorization.ok) {
    return stakeholderApiError(
      authorization.status,
      authorization.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
      authorization.status === 401 ? "Authentication required." : "Permission denied.",
    );
  }
  const { id } = await context.params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) {
    return stakeholderApiError(404, "NOT_FOUND", "Stakeholder not found.");
  }
  try {
    const milestone = await createStakeholderMilestone(
      id,
      parseMilestoneInput(await request.json()),
      authorization.actor.id,
    );
    return NextResponse.json({ data: { id: milestone } }, { status: 201 });
  } catch (error) {
    return stakeholderMutationErrorResponse(error, "Stakeholder milestone create");
  }
}
