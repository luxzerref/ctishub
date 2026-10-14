import { requireServerPermission } from "@/modules/auth/authorization";
import { stakeholderMutationErrorResponse, stakeholderApiError } from "@/modules/stakeholders/http";
import { parseCsirtInput, saveStakeholderCsirt } from "@/modules/stakeholders/domain-mutations";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const authorization = await requireServerPermission("stakeholder-csirt:update");
  if (!authorization.ok) {
    return stakeholderApiError(
      authorization.status,
      authorization.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
      authorization.status === 401 ? "Authentication required." : "Permission denied.",
    );
  }

  const { id } = await context.params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) {
    return stakeholderApiError(400, "VALIDATION_ERROR", "Invalid stakeholder identifier.");
  }

  try {
    const input = parseCsirtInput(await request.json(), true);
    await saveStakeholderCsirt(id, input, authorization.actor.id);
    return Response.json({ data: { id } });
  } catch (error) {
    return stakeholderMutationErrorResponse(error, "Stakeholder CSIRT update");
  }
}
