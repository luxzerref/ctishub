import { NextResponse } from "next/server";

import { requireServerPermission } from "@/modules/auth/authorization";
import { stakeholderApiError } from "@/modules/stakeholders/http";
import { getStakeholderProgress } from "@/modules/stakeholders/read";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const authorization = await requireServerPermission("stakeholders:read");
  if (!authorization.ok) {
    const status = authorization.status;
    return stakeholderApiError(
      status,
      status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
      "Stakeholder progress access is not allowed.",
    );
  }

  const { id } = await context.params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) {
    return stakeholderApiError(404, "NOT_FOUND", "Stakeholder not found.");
  }

  const progress = await getStakeholderProgress(id);
  if (!progress) {
    return stakeholderApiError(404, "NOT_FOUND", "Stakeholder not found.");
  }

  return NextResponse.json({ data: progress });
}
