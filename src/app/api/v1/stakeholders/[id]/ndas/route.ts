import { NextResponse } from "next/server";

import { requireServerPermission } from "@/modules/auth/authorization";
import { stakeholderApiError, stakeholderMutationErrorResponse } from "@/modules/stakeholders/http";
import { createStakeholderNda, parseNdaInput } from "@/modules/stakeholders/domain-mutations";
import { getStakeholderNdas } from "@/modules/stakeholders/read";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const authorization = await requireServerPermission("stakeholder-nda:read");
    if (!authorization.ok) {
      const status = authorization.status;
      return stakeholderApiError(status, status === 401 ? "UNAUTHORIZED" : "FORBIDDEN", "NDA access is not allowed.");
    }
    const { id } = await context.params;
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) {
      return stakeholderApiError(404, "NOT_FOUND", "Stakeholder not found.");
    }
    const ndas = await getStakeholderNdas(id);
    if (!ndas) return stakeholderApiError(404, "NOT_FOUND", "Stakeholder not found.");
    return NextResponse.json({ data: ndas });
  } catch (error) {
    console.error("Stakeholder NDA query failed.", { errorName: error instanceof Error ? error.name : "UnknownError" });
    return stakeholderApiError(500, "INTERNAL_ERROR", "NDA records could not be loaded.");
  }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const authorization = await requireServerPermission("stakeholder-nda:create");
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
    const ndaId = await createStakeholderNda(id, parseNdaInput(await request.json()), authorization.actor.id);
    return NextResponse.json({ data: { id: ndaId } }, { status: 201 });
  } catch (error) {
    return stakeholderMutationErrorResponse(error, "Stakeholder NDA create");
  }
}
