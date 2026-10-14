import { NextResponse } from "next/server";

import { requireServerPermission } from "@/modules/auth/authorization";
import { stakeholderApiError, stakeholderMutationErrorResponse } from "@/modules/stakeholders/http";
import { parseIpAssetInput, updateStakeholderIpAsset } from "@/modules/stakeholders/domain-mutations";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; assetId: string }> },
) {
  const authorization = await requireServerPermission("stakeholder-ip:update");
  if (!authorization.ok) {
    return stakeholderApiError(
      authorization.status,
      authorization.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
      authorization.status === 401 ? "Authentication required." : "Permission denied.",
    );
  }
  const { id, assetId } = await context.params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id) || !/^[A-Za-z0-9_-]{1,64}$/.test(assetId)) {
    return stakeholderApiError(404, "NOT_FOUND", "Stakeholder IP asset not found.");
  }
  try {
    const updated = await updateStakeholderIpAsset(
      id,
      assetId,
      parseIpAssetInput(await request.json(), true),
      authorization.actor.id,
    );
    if (!updated) return stakeholderApiError(404, "NOT_FOUND", "Stakeholder IP asset not found.");
    return NextResponse.json({ data: { id: assetId } });
  } catch (error) {
    return stakeholderMutationErrorResponse(error, "Stakeholder IP asset update");
  }
}
