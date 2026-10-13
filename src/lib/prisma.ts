import { PrismaClient } from "@prisma/client";

function getTestDatabaseUrl(): string | undefined {
  if (process.env.NODE_ENV !== "test") {
    return undefined;
  }

  const value = process.env.CTIS_TEST_DATABASE_URL;
  if (!value) {
    throw new Error("CTIS_TEST_DATABASE_URL is required when Prisma runs in test mode.");
  }

  let testUrl: URL;
  try {
    testUrl = new URL(value);
  } catch {
    throw new Error("CTIS_TEST_DATABASE_URL must be a valid PostgreSQL URL.");
  }

  const databaseName = decodeURIComponent(testUrl.pathname.replace(/^\/+/, ""));
  if (!["postgres:", "postgresql:"].includes(testUrl.protocol) || databaseName !== "ctis_management_test") {
    throw new Error("Prisma test connections are restricted to ctis_management_test.");
  }

  return value;
}

const testDatabaseUrl = getTestDatabaseUrl();
const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "production" ? ["error"] : ["error", "warn"],
    ...(testDatabaseUrl ? { datasources: { db: { url: testDatabaseUrl } } } : {}),
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export default prisma;
