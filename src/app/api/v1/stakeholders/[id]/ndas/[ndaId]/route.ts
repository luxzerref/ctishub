import { NextResponse } from "next/server";

import { requireServerPermission } from "@/modules/auth/authorization";
import { stakeholderApiError, stakeholderMutationErrorResponse } from "@/modules/stakeholders/http";
import { parseNdaInput, updateStakeholderNda } from "@/modules/stakeholders/domain-mutations";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; ndaId: string }> },
) {
  const authorization = await requireServerPermission("stakeholder-nda:update");
  if (!authorization.ok) {
    return stakeholderApiError(
      authorization.status,
      authorization.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
      authorization.status === 401 ? "Authentication required." : "Permission denied.",
    );
  }
  const { id, ndaId } = await context.params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id) || !/^[A-Za-z0-9_-]{1,64}$/.test(ndaId)) {
    return stakeholderApiError(404, "NOT_FOUND", "Stakeholder NDA not found.");
  }
  try {
    const updated = await updateStakeholderNda(
      id,
      ndaId,
      parseNdaInput(await request.json(), true),
      authorization.actor.id,
    );
    if (!updated) return stakeholderApiError(404, "NOT_FOUND", "Stakeholder NDA not found.");
    return NextResponse.json({ data: { id: ndaId } });
  } catch (error) {
    return stakeholderMutationErrorResponse(error, "Stakeholder NDA update");
  }
}
