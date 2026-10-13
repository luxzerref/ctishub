import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";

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
