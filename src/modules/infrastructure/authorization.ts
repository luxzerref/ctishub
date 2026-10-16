import type { Prisma } from "@prisma/client";

export class VmAuthorizationError extends Error {
  constructor() {
    super("VM module permission denied.");
    this.name = "VmAuthorizationError";
  }
}

export async function assertVmPermission(
  client: Pick<Prisma.TransactionClient, "user">,
  actorId: string,
  requiredPermission: string,
): Promise<void> {
  const user = await client.user.findUnique({
    where: { id: actorId },
    select: {
      isActive: true,
      roles: {
        where: { role: { isActive: true } },
        select: {
          role: {
            select: {
              permissions: {
                select: { permission: { select: { code: true } } },
              },
            },
          },
        },
      },
    },
  });
  const granted = user?.roles.some(({ role }) =>
    role.permissions.some(({ permission }) => permission.code === requiredPermission),
  );
  if (!user?.isActive || !granted) throw new VmAuthorizationError();
}
