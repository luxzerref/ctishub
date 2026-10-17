import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";

export function withPrismaTransaction<T>(
  transaction: Prisma.TransactionClient | undefined,
  operation: (transaction: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return transaction ? operation(transaction) : prisma.$transaction(operation);
}
