import { getServerSession } from "next-auth";

import { prisma } from "@/lib/prisma";
import { authOptions } from "@/modules/auth/auth-options";
import { isSessionCurrent } from "@/modules/auth/session-liveness";

const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  Vary: "Cookie",
};

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    const identity = session?.user?.id && typeof session.user.sessionVersion === "number"
      ? { userId: session.user.id, sessionVersion: session.user.sessionVersion }
      : null;

    if (!identity || !(await isSessionCurrent(prisma, identity))) {
      return Response.json({ active: false }, { status: 401, headers });
    }

    return Response.json({ active: true }, { headers });
  } catch (error) {
    // A temporary PostgreSQL/network outage must not be reported as revoked access.
    console.error("Session liveness check unavailable.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return Response.json(
      { error: "SESSION_CHECK_UNAVAILABLE" },
      { status: 503, headers },
    );
  }
}
