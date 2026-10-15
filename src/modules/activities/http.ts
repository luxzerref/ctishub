import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";

import { ActivityMutationError } from "@/modules/activities/mutations";

export function activityApiError(status: number, code: string, message: string) {
  return NextResponse.json(
    { error: { code, message, request_id: randomUUID() } },
    { status },
  );
}

export function activityMutationErrorResponse(error: unknown, operation: string) {
  if (error instanceof ActivityMutationError) {
    return activityApiError(error.status, error.code, "The requested activity change could not be saved.");
  }
  if (error instanceof SyntaxError) {
    return activityApiError(400, "INVALID_BODY", "Request body must be valid JSON.");
  }
  console.error(`${operation} failed.`, {
    errorName: error instanceof Error ? error.name : "UnknownError",
  });
  return activityApiError(500, "INTERNAL_ERROR", "The activity change could not be saved.");
}

export function activityReadError(error: unknown, operation: string) {
  if (error instanceof SyntaxError) {
    return activityApiError(400, "INVALID_BODY", "Request must be valid.");
  }
  console.error(`${operation} failed.`, {
    errorName: error instanceof Error ? error.name : "UnknownError",
  });
  return activityApiError(500, "INTERNAL_ERROR", "Activities could not be loaded.");
}
