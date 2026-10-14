import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";

import { StakeholderDomainMutationError } from "@/modules/stakeholders/domain-mutations";
import { StakeholderMutationError } from "@/modules/stakeholders/mutations";

export function stakeholderApiError(status: number, code: string, message: string) {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        request_id: randomUUID(),
      },
    },
    { status },
  );
}

export function stakeholderMutationErrorResponse(error: unknown, operation: string) {
  if (error instanceof StakeholderMutationError || error instanceof StakeholderDomainMutationError) {
    return stakeholderApiError(error.status, error.code, "The requested stakeholder change could not be saved.");
  }
  if (error instanceof SyntaxError) {
    return stakeholderApiError(400, "INVALID_BODY", "Request body must be valid JSON.");
  }
  console.error(`${operation} failed.`, {
    errorName: error instanceof Error ? error.name : "UnknownError",
  });
  return stakeholderApiError(500, "INTERNAL_ERROR", "The stakeholder change could not be saved.");
}
