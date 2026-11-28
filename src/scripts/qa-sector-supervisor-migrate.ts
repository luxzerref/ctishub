import { readdirSync } from "node:fs";
import { basename, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";

import nextEnv from "@next/env";
import { PrismaClient } from "@prisma/client";

// Accept the original Pembina migration if not yet applied, followed by
// this new forward migration. Never permit unrelated pending migrations.
const allowedMigrations = [
  "20261127040000_stakeholder_sector_supervisor",
  "20261127053000_stakeholder_supervisor_internal_uker",
  "20261127060000_stakeholder_ctis_labeling",
  "20261128010000_ctis_label_without_supervisor",
] as const;
const expectedDatabase = "ctis_management_qa";
const expectedUser = "ctis_app_qa";
const confirmation = "MIGRATE ctis_management_qa PEMBINA";

type MigrationRow = { migration_name: string; finished_at: Date | null; rolled_back_at: Date | null };
type Identity = { database: string; username: string };

async function main(): Promise<void> {
  nextEnv.loadEnvConfig(process.cwd(), false);
  if (process.env.NODE_ENV !== "production" || basename(process.cwd()) !== "ctishub-masterdata-qa") {
    throw new Error("STOP: QA Pembina Sektor migration must run from ctishub-masterdata-qa with NODE_ENV=production.");
  }
  const raw = process.env.DATABASE_URL;
  if (!raw) throw new Error("STOP: DATABASE_URL is not configured.");
  const url = new URL(raw);
  if (
    !["postgresql:", "postgres:"].includes(url.protocol) ||
    url.hostname !== "127.0.0.1" ||
    (url.port && url.port !== "5432") ||
    decodeURIComponent(url.username) !== expectedUser ||
    decodeURIComponent(url.pathname.replace(/^\/+/, "")) !== expectedDatabase ||
    !url.password ||
    (url.searchParams.has("schema") && url.searchParams.get("schema") !== "public")
  ) throw new Error("STOP: Database must be local ctis_app_qa/ctis_management_qa.");

  const client = new PrismaClient({ datasources: { db: { url: raw } } });
  await client.$connect();
  try {
    const [identity] = await client.$queryRaw<Identity[]>`
      SELECT current_database() AS database, current_user AS username
    `;
    if (identity?.database !== expectedDatabase || identity.username !== expectedUser) {
      throw new Error("STOP: Connected database is not the isolated QA instance.");
    }
    const rows = await client.$queryRaw<MigrationRow[]>`
      SELECT migration_name, finished_at, rolled_back_at FROM "_prisma_migrations"
    `;
    if (rows.some(row => !row.finished_at && !row.rolled_back_at)) {
      throw new Error("STOP: Pending failed migration. Review Prisma migration history first.");
    }
    const applied = new Set(rows.filter(row => !!row.finished_at).map(row => row.migration_name));
    const local = readdirSync(resolve("prisma/migrations"), { withFileTypes: true })
      .filter(dir => dir.isDirectory()).map(dir => dir.name).sort();
    const pending = local.filter(name => !applied.has(name));
    if (pending.length === 0) {
      stdout.write("No pending QA migrations. Nothing changed.\n");
      return;
    }
    const expectedPending = allowedMigrations.filter(name => !applied.has(name));
    if (pending.join("|") !== expectedPending.join("|")) {
      throw new Error("STOP: Unexpected pending migrations: " + pending.join(", "));
    }
  } finally {
    await client.$disconnect();
  }

  if (!stdin.isTTY || !stdout.isTTY) throw new Error("STOP: An interactive QA terminal is required.");
  stdout.write("JUSTCTIS HUB - SECTOR SUPERVISOR (QA ONLY)\n");
  stdout.write("Target: ctis_management_qa / 127.0.0.1\n");
  stdout.write("Allowed migrations: " + allowedMigrations.join(", ") + "\n");
  stdout.write("The migrations add Pembina/CTIS Labeling columns if missing and allow standalone CTIS labels when Pembina is unset; existing stakeholder values are unchanged.\n");
  const terminal = createInterface({ input: stdin, output: stdout });
  try {
    const answer = (await terminal.question('Type "' + confirmation + '" to continue: ')).trim();
    if (answer !== confirmation) {
      stdout.write("Cancelled: no changes applied.\n");
      return;
    }
  } finally {
    terminal.close();
  }

  const result = spawnSync("npx", ["--no-install", "prisma", "migrate", "deploy"], {
    stdio: "inherit", shell: false,
    env: { ...process.env, DATABASE_URL: raw },
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error("Prisma migration failed.");
  stdout.write("QA migration complete. Next: npx prisma generate, typecheck, tests, build, restart.\n");
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : "QA Pembina Sektor migration failed.");
  process.exitCode = 1;
});
