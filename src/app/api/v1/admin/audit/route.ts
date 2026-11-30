import { prisma } from "@/lib/prisma";
import { adminRequest } from "@/modules/admin/common";

export async function GET() {
  return adminRequest("administration:audit-read", "read administration audit", async () => {
    const data = await prisma.auditLog.findMany({
      where: { action: { startsWith: "administration." } },
      orderBy: { createdAt: "desc" }, take: 100,
      select: {
        id: true, action: true, entityType: true, entityId: true, createdAt: true, source: true,
        actor: { select: { fullName: true, email: true } },
      },
    });
    return Response.json({ data });
  });
}
