import { NextResponse } from "next/server";

import { requireServerPermission } from "@/modules/auth/authorization";
import { stakeholderApiError } from "@/modules/stakeholders/http";
import { setStakeholderArchived } from "@/modules/stakeholders/mutations";

async function changeArchiveState(
  id: string,
  archived: boolean,
  permission: "stakeholders:archive" | "stakeholders:restore",
) {
  const authorization = await requireServerPermission(permission);
  if (!authorization.ok) {
    return stakeholderApiError(
      authorization.status,
      authorization.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
      authorization.status === 401 ? "Authentication required." : "Permission denied.",
    );
  }
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) {
    return stakeholderApiError(400, "VALIDATION_ERROR", "Invalid stakeholder identifier.");
  }

  try {
    const changed = await setStakeholderArchived(id, archived, authorization.actor.id);
    if (!changed) return stakeholderApiError(404, "NOT_FOUND", "Stakeholder not found.");
    return NextResponse.json({ data: { id, archived } });
  } catch (error) {
    console.error("Stakeholder archive operation failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return stakeholderApiError(500, "INTERNAL_ERROR", "Stakeholder archive state could not be changed.");
  }
}

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return changeArchiveState(id, true, "stakeholders:archive");
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return changeArchiveState(id, false, "stakeholders:restore");
}
