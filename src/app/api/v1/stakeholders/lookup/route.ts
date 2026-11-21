import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { requireServerPermission } from "@/modules/auth/authorization";

/** Limited, permissioned lookup: parent must already exist. Never creates data. */
export async function GET(request: Request) {
  const authorization = await requireServerPermission("stakeholders:read");
  if (!authorization.ok) {
    return NextResponse.json({ error: { code: authorization.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN" } },
      { status: authorization.status });
  }
  const params = new URL(request.url).searchParams;
  const search = (params.get("search") ?? "").trim();
  const excludeId = params.get("exclude_id") ?? "";
  if (search.length > 100 || (excludeId && !/^[A-Za-z0-9_-]{1,64}$/.test(excludeId))) {
    return NextResponse.json({ error: { code: "VALIDATION_ERROR" } }, { status: 400 });
  }
  if (search.length < 2) return NextResponse.json({ data: [] });
  const data = await prisma.stakeholder.findMany({
    where: {
      archivedAt: null,
      ...(excludeId ? { id: { not: excludeId } } : {}),
      OR: [
        { name: { contains: search, mode: "insensitive" } },
        { code: { contains: search, mode: "insensitive" } },
        { legalName: { contains: search, mode: "insensitive" } },
      ],
    },
    select: { id: true, name: true, code: true },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    take: 20,
  });
  return NextResponse.json({ data }, { headers: { "Cache-Control": "no-store" } });
}
