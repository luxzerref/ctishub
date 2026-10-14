import { NextResponse } from "next/server";

import { requireServerPermission } from "@/modules/auth/authorization";
import { stakeholderApiError } from "@/modules/stakeholders/http";
import {
  parseStakeholderMutation,
  StakeholderMutationError,
  updateStakeholder,
} from "@/modules/stakeholders/mutations";
import { getStakeholderOverview } from "@/modules/stakeholders/read";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const authorization = await requireServerPermission("stakeholders:read");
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

    const csirtAuthorization = await requireServerPermission("stakeholder-csirt:read");
    if (!csirtAuthorization.ok && csirtAuthorization.status === 401) {
      return stakeholderApiError(401, "UNAUTHORIZED", "Authentication required.");
    }
    const stakeholder = await getStakeholderOverview(id, { csirt: csirtAuthorization.ok });
    if (!stakeholder) {
      return stakeholderApiError(404, "NOT_FOUND", "Stakeholder not found.");
    }

    return NextResponse.json({ data: stakeholder });
  } catch (error) {
    console.error("Stakeholder detail query failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return stakeholderApiError(500, "INTERNAL_ERROR", "Stakeholder could not be loaded.");
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const authorization = await requireServerPermission("stakeholders:update");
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
    const input = parseStakeholderMutation(await request.json(), true);
    const updated = await updateStakeholder(id, input, authorization.actor.id);
    if (!updated) return stakeholderApiError(404, "NOT_FOUND", "Stakeholder not found.");
    return NextResponse.json({ data: { id } });
  } catch (error) {
    if (error instanceof StakeholderMutationError) {
      return stakeholderApiError(error.status, error.code, "Stakeholder data could not be saved.");
    }
    if (error instanceof SyntaxError) {
      return stakeholderApiError(400, "INVALID_BODY", "Request body must be valid JSON.");
    }
    console.error("Stakeholder update failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return stakeholderApiError(500, "INTERNAL_ERROR", "Stakeholder could not be updated.");
  }
}
