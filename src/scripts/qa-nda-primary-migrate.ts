import { chmodSync, mkdtempSync, readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { createInterface } from "node:readline/promises";
import nextEnv from "@next/env";
import { PrismaClient } from "@prisma/client";

const migration = "20261209090000_nda_primary_selection";
const confirmation = "MIGRATE ctis_management_qa NDA PRIMARY";
const identitySql = "SELECT current_database()::text AS database_name, current_user::text AS user_name, current_schema()::text AS schema_name, host(inet_server_addr()) AS host, inet_server_port() AS port";
const countSql = "SELECT (SELECT count(*) FROM stakeholder_ndas) AS nda, (SELECT count(*) FROM stakeholder_nda_approvals) AS approvals, (SELECT count(*) FROM stakeholders) AS stakeholders, (SELECT count(*) FROM documents) AS documents, (SELECT count(*) FROM document_stakeholders) AS links, (SELECT count(*) FROM document_versions) AS versions";
const verificationSql = `SELECT count(*) AS count FROM stakeholder_ndas n WHERE n."agreementStage" NOT IN ('unknown','draft','final') OR n."selectionStatus" NOT IN ('unselected','primary','historical') OR (n."selectionStatus"='primary' AND (n."agreementStage"<>'final' OR n."documentId" IS NULL)) OR (n."selectionStatus"='primary' AND EXISTS (SELECT 1 FROM stakeholder_ndas other WHERE other."stakeholderId"=n."stakeholderId" AND other.id<>n.id AND other."selectionStatus"='primary'))`;
type Identity = { database_name: string; user_name: string; schema_name: string; host: string; port: number };
type MigrationRow = { migration_name: string; checksum: string; finished_at: Date | null; rolled_back_at: Date | null };
type Counts = Record<string, bigint>;

function stop(message: string): never {
  throw new Error("STOP: " + message);
}
function run(command: string, args: string[], env: NodeJS.ProcessEnv, input?: string) {
  const result = spawnSync(command, args, {
    env,
    encoding: "utf8",
    stdio: input === undefined ? "inherit" : ["pipe", "inherit", "inherit"],
    ...(input === undefined ? {} : { input }),
  });
  if (result.error || result.status !== 0) stop(command + " failed; inspect local output.");
}
function requireInactive() {
  const result = spawnSync("systemctl", ["--user", "is-active", "ctis-masterdata-qa.service"], { encoding: "utf8" });
  if (result.error || result.stdout.trim() !== "inactive") stop("QA service must be inactive before apply.");
}
async function verifyTarget(client: PrismaClient) {
  const [row] = await client.$queryRawUnsafe<Identity[]>(identitySql);
  if (!row || row.database_name !== "ctis_management_qa" || row.user_name !== "ctis_app_qa" ||
      row.schema_name !== "public" || row.host !== "127.0.0.1" || row.port !== 5432) {
    stop("Actual connection does not match the QA database.");
  }
}
async function pendingMigrations(client: PrismaClient) {
  const rows = await client.$queryRawUnsafe<MigrationRow[]>(
    "SELECT migration_name, checksum, finished_at, rolled_back_at FROM _prisma_migrations ORDER BY started_at"
  );
  if (rows.some(row => !row.finished_at && !row.rolled_back_at)) stop("Unresolved migration history.");
  const root = resolve("prisma/migrations");
  const names = readdirSync(root, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name).sort();
  const applied = rows.filter(row => row.finished_at && !row.rolled_back_at);
  for (const row of applied) {
    if (!names.includes(row.migration_name)) stop("Database contains migration missing from checkout.");
    const checksum = createHash("sha256").update(readFileSync(join(root, row.migration_name, "migration.sql"))).digest("hex");
    if (checksum !== row.checksum) stop("Migration checksum mismatch: " + row.migration_name);
  }
  return names.filter(name => !applied.some(row => row.migration_name === name));
}
async function checkConsistency(client: PrismaClient) {
  const [row] = await client.$queryRawUnsafe<{ count: bigint }[]>(verificationSql);
  if (!row || row.count !== 0n) stop("NDA metadata consistency check failed.");
}
async function counts(client: PrismaClient) {
  const [row] = await client.$queryRawUnsafe<Counts[]>(countSql);
  if (!row) stop("Cannot read QA row counts.");
  return row;
}
function countText(row: Counts) {
  return Object.fromEntries(Object.entries(row).map(([key, value]) => [key, String(value)]));
}
async function main() {
  const action = process.argv[2];
  if (process.argv.length !== 3 || (action !== "check" && action !== "apply")) stop("Usage: qa-nda-primary-migrate.ts check|apply");
  if (process.env.NODE_ENV !== "production" || realpathSync(process.cwd()) !== realpathSync(join(homedir(), "ctishub-masterdata-qa"))) stop("Run only from the QA worktree with NODE_ENV=production.");
  nextEnv.loadEnvConfig(process.cwd(), false);
  const raw = process.env.DATABASE_URL;
  if (!raw) stop("QA database configuration is missing.");
  const url = new URL(raw);
  if (!["postgres:", "postgresql:"].includes(url.protocol) || url.hostname !== "127.0.0.1" ||
      (url.port || "5432") !== "5432" || decodeURIComponent(url.username) !== "ctis_app_qa" ||
      decodeURIComponent(url.pathname) !== "/ctis_management_qa" || !url.password ||
      (url.searchParams.get("schema") ?? "public") !== "public") stop("DATABASE_URL is not the approved QA target.");
  const client = new PrismaClient({ datasources: { db: { url: raw } } });
  try {
    await verifyTarget(client);
    const pending = await pendingMigrations(client);
    if (pending.length === 0) {
      await checkConsistency(client);
      console.log("NDA MIGRATION ALREADY APPLIED; consistency PASS");
      return;
    }
    if (pending.length !== 1 || pending[0] !== migration) stop("Unexpected pending migrations; no change made.");
    const before = await counts(client);
    console.log("QA target verified; pending:", migration);
    console.log("Before:", countText(before));
    if (action === "check") {
      console.log("READ ONLY PRECHECK PASS");
      return;
    }
    requireInactive();
    if (!process.stdin.isTTY || !process.stdout.isTTY) stop("Apply requires an interactive terminal.");
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    try {
      if ((await rl.question("Type " + confirmation + " to back up and migrate: ")).trim() !== confirmation) stop("Confirmation cancelled.");
    } finally {
      rl.close();
    }
    await verifyTarget(client);
    requireInactive();
    const rechecked = await pendingMigrations(client);
    if (rechecked.length !== 1 || rechecked[0] !== migration) stop("Migration history changed after confirmation.");
    const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("PG"))) as NodeJS.ProcessEnv;
    env.PGPASSWORD = decodeURIComponent(url.password);
    env.PGOPTIONS = "-c search_path=public";
    const connection = ["--host=127.0.0.1", "--port=5432", "--username=ctis_app_qa", "--dbname=ctis_management_qa", "--no-password"];
    const backupDir = mkdtempSync(join(homedir(), "ctis-nda-primary-qa-backup-"));
    chmodSync(backupDir, 0o700);
    const backup = join(backupDir, "qa-before-nda-primary.dump");
    run("pg_dump", [...connection, "--format=custom", "--file=" + backup], env);
    chmodSync(backup, 0o600);
    if (!statSync(backup).size) stop("Empty backup.");
    const archive = spawnSync("pg_restore", ["--list", backup], { env, stdio: "ignore" });
    if (archive.error || archive.status !== 0) stop("Backup archive validation failed.");
    console.log("Backup verified:", backup);
    const sql = readFileSync(join("prisma/migrations", migration, "migration.sql"), "utf8").trim();
    if (!/^BEGIN\s*;/im.test(sql) || !/COMMIT\s*;$/i.test(sql)) stop("Migration must contain an explicit transaction.");
    const rehearsal = sql.replace(/^BEGIN\s*;/im, "BEGIN; SET LOCAL lock_timeout = '5s'; SET LOCAL statement_timeout = '120s';")
      .replace(/COMMIT\s*;$/i, "DO $nda$ BEGIN IF EXISTS (SELECT 1 FROM (" + verificationSql + ") q WHERE q.count <> 0) THEN RAISE EXCEPTION 'NDA consistency failed'; END IF; END; $nda$; ROLLBACK;");
    run("psql", [...connection, "-X", "-v", "ON_ERROR_STOP=1"], env, rehearsal);
    console.log("DDL REHEARSAL PASS (rolled back)");
    await verifyTarget(client);
    requireInactive();
    const finalPending = await pendingMigrations(client);
    if (finalPending.length !== 1 || finalPending[0] !== migration) stop("Migration history changed before apply.");
    run("npx", ["--no-install", "prisma", "migrate", "deploy"], { ...process.env, DATABASE_URL: raw });
    if ((await pendingMigrations(client)).length !== 0) stop("Migration still pending.");
    await checkConsistency(client);
    const after = await counts(client);
    console.log("After:", countText(after));
    if (Object.keys(before).some(key => before[key] !== after[key])) stop("Row counts changed. Inspect backup and QA database before restart.");
    console.log("MIGRATION PASS");
  } finally {
    await client.$disconnect();
  }
}
main().catch(error => {
  console.error(error instanceof Error && error.message.startsWith("STOP:") ? error.message : "STOP: QA migration failed. Inspect local logs; do not reset the database.");
  process.exitCode = 1;
});
