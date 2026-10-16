import { NextResponse } from "next/server";

import { VmAuthorizationError } from "@/modules/infrastructure/authorization";

export function infrastructureApiError(
  status: number,
  code: string,
  message: string,
): NextResponse {
  return NextResponse.json({ error: { code, message } }, { status });
}

export function servicePermissionError(error: unknown): NextResponse | null {
  return error instanceof VmAuthorizationError ? permissionError(403) : null;
}

export function permissionError(status: 401 | 403): NextResponse {
  return infrastructureApiError(
    status,
    status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
    status === 401 ? "Authentication required." : "Permission denied.",
  );
}
