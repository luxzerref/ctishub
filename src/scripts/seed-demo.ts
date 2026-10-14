import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

import nextEnv from "@next/env";

const { loadEnvConfig } = nextEnv;
const allowedDatabase = "ctis_management_demo";
const allowedHosts = new Set(["localhost", "127.0.0.1", "::1"]);
const confirmationPhrase = "SEED CTIS DEMO DATA";

class DemoSeedInputError extends Error {}

function assertDemoDatabaseTarget(): void {
  if (process.env.NODE_ENV === "production" || process.env.NODE_ENV === "test") {
    throw new DemoSeedInputError("Demo seeding is available only from an authorized local development terminal.");
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new DemoSeedInputError("DATABASE_URL must be configured for the local demo database.");
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(databaseUrl);
  } catch {
    throw new DemoSeedInputError("DATABASE_URL must be a valid PostgreSQL URL.");
  }

  const databaseName = decodeURIComponent(parsedUrl.pathname.replace(/^\/+/, ""));
  if (
    !["postgres:", "postgresql:"].includes(parsedUrl.protocol) ||
    databaseName !== allowedDatabase ||
    !allowedHosts.has(parsedUrl.hostname)
  ) {
    throw new DemoSeedInputError("Demo seeding is restricted to local ctis_management_demo.");
  }
}

async function main(): Promise<void> {
  loadEnvConfig(process.cwd());
  assertDemoDatabaseTarget();

  const [{ prisma }, { seedDemoData }] = await Promise.all([
    import("@/lib/prisma"),
    import("@/modules/demo/seed"),
  ]);
  const terminal = createInterface({ input: stdin, output: stdout });

  try {
    if (!stdin.isTTY || !stdout.isTTY) {
      throw new DemoSeedInputError("Demo seeding requires an interactive terminal.");
    }

    await prisma.$connect();
    const [database] = await prisma.$queryRaw<Array<{ databaseName: string }>>`
      SELECT current_database() AS "databaseName"
    `;
    if (database?.databaseName !== allowedDatabase) {
      throw new DemoSeedInputError("Connected database is not local ctis_management_demo.");
    }

    stdout.write("\nDemo seed plan:\n");
    stdout.write(`  Database: ${allowedDatabase} (local demo database only)\n`);
    stdout.write("  Content: 25 fictional Stakeholders, 10 demo sectors, one explicitly non-SOP workflow\n");
    stdout.write("  Synthetic milestones, NDA metadata, IP/domain assets, whitelist requests, CSIRT, and activity records\n");
    stdout.write("  No user accounts, role assignments, permission grants, documents, or external/firewall actions\n");
    stdout.write("  Existing records are never overwritten; conflicting demo identifiers abort the transaction.\n\n");

    const confirmation = await terminal.question(`Type "${confirmationPhrase}" to continue: `);
    if (confirmation !== confirmationPhrase) {
      throw new DemoSeedInputError("Demo seed cancelled; no changes were made.");
    }

    const result = await seedDemoData(prisma);
    stdout.write(
      `Seed complete: ${result.stakeholdersCreated} Stakeholders, ${result.sectorsCreated} sectors, ` +
      `${result.instancesCreated} workflow instances, ${result.milestonesCreated} milestones, ` +
      `${result.ndasCreated} NDAs, ${result.ipAssetsCreated} whitelist assets, ` +
      `${result.csirtsCreated} CSIRT records, and ${result.activitiesCreated} activities created.\n`,
    );
  } finally {
    terminal.close();
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  if (error instanceof DemoSeedInputError) {
    console.error(error.message);
  } else {
    console.error("Demo seed failed due to an internal or database error; no connection details were displayed.");
  }
  process.exitCode = 1;
});
