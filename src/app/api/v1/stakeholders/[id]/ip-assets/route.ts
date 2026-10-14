import { NextResponse } from "next/server";

import { requireServerPermission } from "@/modules/auth/authorization";
import { stakeholderApiError } from "@/modules/stakeholders/http";
import { getStakeholderIpAssets } from "@/modules/stakeholders/read";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const authorization = await requireServerPermission("stakeholder-ip:read");
    if (!authorization.ok) {
      const status = authorization.status;
      return stakeholderApiError(status, status === 401 ? "UNAUTHORIZED" : "FORBIDDEN", "IP asset access is not allowed.");
    }
    const { id } = await context.params;
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) {
      return stakeholderApiError(404, "NOT_FOUND", "Stakeholder not found.");
    }
    const assets = await getStakeholderIpAssets(id);
    if (!assets) return stakeholderApiError(404, "NOT_FOUND", "Stakeholder not found.");
    return NextResponse.json({ data: assets });
  } catch (error) {
    console.error("Stakeholder IP asset query failed.", { errorName: error instanceof Error ? error.name : "UnknownError" });
    return stakeholderApiError(500, "INTERNAL_ERROR", "IP assets could not be loaded.");
  }
}
