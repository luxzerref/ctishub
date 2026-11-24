import { readdirSync } from "node:fs";
import { basename, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";

import nextEnv from "@next/env";
import { PrismaClient } from "@prisma/client";

const expectedMigration = "20261124100000_nextcloud_document_index";
const expectedDatabase = "ctis_management_qa";
const expectedUser = "ctis_app_qa";
const confirmation = "MIGRATE ctis_management_qa INDEX";

type MigrationRow = { migration_name: string; finished_at: Date | null; rolled_back_at: Date | null };
type IdentityRow = { database: string; username: string };

async function main() {
  nextEnv.loadEnvConfig(process.cwd(), false);
  if (process.env.NODE_ENV !== "production" || basename(process.cwd()) !== "ctishub-masterdata-qa") {
    throw new Error("STOP: This command only runs in the isolated CTIS QA directory with NODE_ENV=production.");
  }
  const raw = process.env.DATABASE_URL;
  if (!raw) throw new Error("STOP: Missing DATABASE_URL.");
  const url = new URL(raw);
  if (
    !["postgresql:", "postgres:"].includes(url.protocol) ||
    url.hostname !== "127.0.0.1" ||
    (url.port && url.port !== "5432") ||
    decodeURIComponent(url.username) !== expectedUser ||
    decodeURIComponent(url.pathname.replace(/^\/+/, "")) !== expectedDatabase ||
    !url.password ||
    (url.searchParams.has("schema") && url.searchParams.get("schema") !== "public")
  ) throw new Error("STOP: PostgreSQL target must be local ctis_app_qa/ctis_management_qa.");

  const client = new PrismaClient({ datasources: { db: { url: raw } } });
  await client.$connect();
  try {
    const [identity] = await client.$queryRaw<IdentityRow[]>`
      SELECT current_database() AS database, current_user AS username
    `;
    if (identity?.database !== expectedDatabase || identity.username !== expectedUser) {
      throw new Error("STOP: Live PostgreSQL identity does not match isolated CTIS QA.");
    }
    const rows = await client.$queryRaw<MigrationRow[]>`
      SELECT migration_name, finished_at, rolled_back_at FROM "_prisma_migrations"
    `;
    if (rows.some(row => !row.finished_at && !row.rolled_back_at)) {
      throw new Error("STOP: A failed or incomplete migration needs manual review.");
    }
    const applied = new Set(rows.filter(row => !!row.finished_at).map(row => row.migration_name));
    const local = readdirSync(resolve("prisma/migrations"), { withFileTypes: true })
      .filter(dirent => dirent.isDirectory()).map(dirent => dirent.name).sort();
    const pending = local.filter(name => !applied.has(name));
    if (pending.length === 0) {
      stdout.write("No pending migrations in isolated QA; nothing changed.\n");
      return;
    }
    if (pending.length !== 1 || pending[0] !== expectedMigration) {
      throw new Error("STOP: Other pending migrations detected: " + pending.join(", "));
    }
  } finally {
    await client.$disconnect();
  }
  if (!stdin.isTTY || !stdout.isTTY) throw new Error("STOP: Interactive QA terminal required.");
  stdout.write("JUSTCTIS HUB - QA DOCUMENT INDEX MIGRATION\n");
  stdout.write("Database: ctis_management_qa (local)\n");
  stdout.write("Migration: " + expectedMigration + "\n");
  stdout.write("No Nextcloud file will be modified.\n");
  const terminal = createInterface({ input: stdin, output: stdout });
  try {
    const entered = (await terminal.question('Type "' + confirmation + '" to proceed: ')).trim();
    if (entered !== confirmation) {
      stdout.write("Cancelled; database unchanged.\n");
      return;
    }
  } finally { terminal.close(); }

  const applied = spawnSync(
    "npx", ["--no-install", "prisma", "migrate", "deploy"],
    { stdio: "inherit", shell: false, env: { ...process.env, DATABASE_URL: raw } },
  );
  if (applied.error) throw applied.error;
  if (applied.status !== 0) throw new Error("Prisma migrate deploy failed.");
  stdout.write("QA document index migration completed. Next: npx prisma generate.\n");
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : "QA document migration failed.");
  process.exitCode = 1;
});
