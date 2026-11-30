import { chmodSync, mkdtempSync, readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";

import nextEnv from "@next/env";
import { PrismaClient } from "@prisma/client";

const migrationName = "20261130080000_masterdata_alias_palette";
const expectedDatabase = "ctis_management_qa";
const expectedUser = "ctis_app_qa";
const confirmation = "MIGRATE ctis_management_qa V3.1";
type MigrationRow = { migration_name: string; checksum: string; finished_at: Date | null; rolled_back_at: Date | null };
type CountRow = { name: string; count: bigint };
type CheckRow = { category: string; count: bigint };

// Fixed SQL only: no request values or connection credentials are interpolated.
const countSql = `SELECT 'stakeholders' AS name, count(*)::bigint AS count FROM stakeholders
UNION ALL SELECT 'ctis_activities', count(*)::bigint FROM ctis_activities
UNION ALL SELECT 'vm_assets', count(*)::bigint FROM vm_assets
UNION ALL SELECT 'sectors', count(*)::bigint FROM sectors
UNION ALL SELECT 'reference_options', count(*)::bigint FROM reference_options ORDER BY name`;
const collisionSql = `WITH identities AS (
  SELECT 'sector'::text AS scope, upper(btrim(v.value)) AS alias, s.id AS owner
  FROM sectors s CROSS JOIN LATERAL (VALUES(s.id),(s.code)) v(value)
  UNION ALL
  SELECT r.category, upper(btrim(v.value)), r.id
  FROM reference_options r CROSS JOIN LATERAL (VALUES(r.id),(r.code)) v(value)
)
SELECT count(*)::bigint AS count FROM (
  SELECT scope, alias FROM identities GROUP BY scope, alias HAVING count(DISTINCT owner) > 1
) collisions`;
const aliasVerifySql = `WITH expected AS (
  SELECT 'sector'::text AS scope, upper(btrim(v.value)) AS alias, s.id AS sector_id, NULL::text AS reference_id
  FROM sectors s CROSS JOIN LATERAL (VALUES(s.id),(s.code),(s."importAlias")) v(value)
  WHERE v.value IS NOT NULL AND btrim(v.value) <> ''
  UNION ALL
  SELECT r.category, upper(btrim(v.value)), NULL::text, r.id
  FROM reference_options r CROSS JOIN LATERAL (VALUES(r.id),(r.code),(r."importAlias")) v(value)
  WHERE v.value IS NOT NULL AND btrim(v.value) <> ''
)
SELECT 'master_alias_missing_or_wrong_owner' AS category, count(*)::bigint AS count
FROM expected e LEFT JOIN master_import_aliases a ON a.scope=e.scope AND a.alias=e.alias
WHERE a.alias IS NULL OR a."sectorId" IS DISTINCT FROM e.sector_id OR a."referenceOptionId" IS DISTINCT FROM e.reference_id
UNION ALL
SELECT 'master_alias_invalid_scope', count(*)::bigint
FROM master_import_aliases a LEFT JOIN reference_options r ON r.id=a."referenceOptionId"
WHERE a.alias <> upper(btrim(a.alias)) OR (a."referenceOptionId" IS NOT NULL AND a.scope IS DISTINCT FROM r.category)`;

const verifySql = `SELECT 'organization_type' AS category, count(*)::bigint AS count
FROM "stakeholders" t LEFT JOIN reference_options r ON r.id=t."organizationOptionId"
WHERE (t."stakeholderType" IS NULL AND t."organizationOptionId" IS NOT NULL)
OR (t."stakeholderType" IS NOT NULL AND (r.id IS NULL OR r.category IS DISTINCT FROM 'organization_type' OR r.code IS DISTINCT FROM t."stakeholderType"))
UNION ALL
SELECT 'sector_supervisor' AS category, count(*)::bigint AS count
FROM "stakeholders" t LEFT JOIN reference_options r ON r.id=t."sectorSupervisorOptionId"
WHERE (t."sector_supervisor_code" IS NULL AND t."sectorSupervisorOptionId" IS NOT NULL)
OR (t."sector_supervisor_code" IS NOT NULL AND (r.id IS NULL OR r.category IS DISTINCT FROM 'sector_supervisor' OR r.code IS DISTINCT FROM t."sector_supervisor_code"))
UNION ALL
SELECT 'ctis_label' AS category, count(*)::bigint AS count
FROM "stakeholders" t LEFT JOIN reference_options r ON r.id=t."ctisLabelOptionId"
WHERE (t."ctis_label_code" IS NULL AND t."ctisLabelOptionId" IS NOT NULL)
OR (t."ctis_label_code" IS NOT NULL AND (r.id IS NULL OR r.category IS DISTINCT FROM 'ctis_label' OR r.code IS DISTINCT FROM t."ctis_label_code"))
UNION ALL
SELECT 'activity_type' AS category, count(*)::bigint AS count
FROM "ctis_activities" t LEFT JOIN reference_options r ON r.id=t."activityTypeOptionId"
WHERE (t."activityType" IS NULL AND t."activityTypeOptionId" IS NOT NULL)
OR (t."activityType" IS NOT NULL AND (r.id IS NULL OR r.category IS DISTINCT FROM 'activity_type' OR r.code IS DISTINCT FROM t."activityType"))
UNION ALL
SELECT 'vm_environment' AS category, count(*)::bigint AS count
FROM "vm_assets" t LEFT JOIN reference_options r ON r.id=t."environmentOptionId"
WHERE (t."environment" IS NULL AND t."environmentOptionId" IS NOT NULL)
OR (t."environment" IS NOT NULL AND (r.id IS NULL OR r.category IS DISTINCT FROM 'vm_environment' OR r.code IS DISTINCT FROM t."environment"))
UNION ALL
SELECT 'vm_operating_system' AS category, count(*)::bigint AS count
FROM "vm_assets" t LEFT JOIN reference_options r ON r.id=t."operatingSystemOptionId"
WHERE (t."operatingSystem" IS NULL AND t."operatingSystemOptionId" IS NOT NULL)
OR (t."operatingSystem" IS NOT NULL AND (r.id IS NULL OR r.category IS DISTINCT FROM 'vm_operating_system' OR r.code IS DISTINCT FROM t."operatingSystem"))
UNION ALL
SELECT 'vm_hypervisor' AS category, count(*)::bigint AS count
FROM "vm_assets" t LEFT JOIN reference_options r ON r.id=t."hypervisorOptionId"
WHERE (t."hypervisor" IS NULL AND t."hypervisorOptionId" IS NOT NULL)
OR (t."hypervisor" IS NOT NULL AND (r.id IS NULL OR r.category IS DISTINCT FROM 'vm_hypervisor' OR r.code IS DISTINCT FROM t."hypervisor"))
UNION ALL
SELECT 'ctis_parent_pair', count(*)::bigint
FROM stakeholders s JOIN reference_options r ON r.id=s."ctisLabelOptionId"
WHERE s."sectorSupervisorOptionId" IS NOT NULL AND r."supervisorOptionId" IS DISTINCT FROM s."sectorSupervisorOptionId"`;

function fail(message: string): never {
  throw new Error("STOP: " + message);
}
function run(command: string, args: string[], env: NodeJS.ProcessEnv, input?: string): void {
  const result = spawnSync(command, args, {
    env, shell: false, input,
    stdio: input === undefined ? "inherit" : ["pipe", "inherit", "inherit"],
  });
  if (result.error || result.status !== 0) fail(command + " failed; inspect local output.");
}
function printCounts(rows: CountRow[]) {
  for (const row of rows) stdout.write(row.name + ": " + row.count.toString() + "\n");
}
function assertInactive() {
  const service = spawnSync("systemctl", ["--user", "is-active", "ctis-masterdata-qa"], { encoding: "utf8" });
  if (service.stdout?.trim() !== "inactive") fail("Stop ctis-masterdata-qa during the approved maintenance window.");
}
async function checkIdentity(client: PrismaClient) {
  const [identity] = await client.$queryRaw<Array<{ database: string; username: string; schema_name: string; address: string; port: number }>>`
    SELECT current_database()::text AS database, current_user::text AS username,
      current_schema()::text AS schema_name, host(inet_server_addr())::text AS address,
      inet_server_port() AS port
  `;
  if (identity?.database !== expectedDatabase || identity.username !== expectedUser ||
    identity.schema_name !== "public" || identity.address !== "127.0.0.1" || identity.port !== 5432) {
    fail("Connected database is not the isolated QA target.");
  }
}
async function pendingMigration(client: PrismaClient): Promise<boolean> {
  const rows = await client.$queryRaw<MigrationRow[]>`
    SELECT migration_name, checksum, finished_at, rolled_back_at FROM "_prisma_migrations"
  `;
  if (rows.some(row => !row.finished_at && !row.rolled_back_at)) fail("Failed migration history; review before continuing.");
  const applied = new Set(rows.filter(row => row.finished_at && !row.rolled_back_at).map(row => row.migration_name));
  const local = readdirSync(resolve("prisma/migrations"), { withFileTypes: true })
    .filter(row => row.isDirectory()).map(row => row.name).sort();
  if ([...applied].some(name => !local.includes(name))) fail("Database has migration history absent from this worktree.");
  for (const row of rows.filter(row => row.finished_at && !row.rolled_back_at)) {
    const checksum = createHash("sha256").update(readFileSync(resolve("prisma/migrations", row.migration_name, "migration.sql"))).digest("hex");
    if (checksum !== row.checksum) fail("Applied migration checksum differs: " + row.migration_name);
  }
  const pending = local.filter(name => !applied.has(name));
  stdout.write("Pending migrations: " + (pending.join(", ") || "(none)") + "\n");
  if (!pending.length && applied.has(migrationName)) return false;
  if (pending.length !== 1 || pending[0] !== migrationName) fail("Only the exact V3.1 migration is permitted.");
  return true;
}
async function verify(client: PrismaClient) {
  const rows = await client.$queryRawUnsafe<CheckRow[]>("SELECT * FROM (" + verifySql + ") relations UNION ALL SELECT * FROM (" + aliasVerifySql + ") aliases");
  for (const row of rows) stdout.write(row.category + " mismatches: " + row.count.toString() + "\n");
  if (rows.some(row => row.count !== 0n)) fail("Foreign-key, hierarchy or alias registry reconciliation failed.");
}

async function main() {
  const mode = process.argv[2] ?? "check";
  if (!["check", "apply"].includes(mode) || process.argv.length > 3) fail("Usage: qa:masterdata-v31 -- check|apply");
  if (process.env.NODE_ENV !== "production" ||
      realpathSync(process.cwd()) !== realpathSync(join(homedir(), "ctishub-v3-review"))) {
    fail("Run only from ~/ctishub-v3-review with NODE_ENV=production.");
  }
  // Read the existing QA environment without copying secrets to the review checkout.
  const qaDirectory = realpathSync(join(homedir(), "ctishub-masterdata-qa"));
  nextEnv.loadEnvConfig(qaDirectory, false);
  const raw = process.env.DATABASE_URL;
  if (!raw) fail("QA DATABASE_URL is missing.");
  let url: URL;
  try { url = new URL(raw); } catch { fail("Invalid QA DATABASE_URL."); }
  if (!["postgresql:", "postgres:"].includes(url.protocol) ||
    url.hostname !== "127.0.0.1" || (url.port && url.port !== "5432") ||
    decodeURIComponent(url.username) !== expectedUser ||
    decodeURIComponent(url.pathname) !== "/" + expectedDatabase ||
    !url.password || (url.searchParams.has("schema") && url.searchParams.get("schema") !== "public")) {
    fail("Only local ctis_app_qa/ctis_management_qa in public schema is permitted.");
  }
  const client = new PrismaClient({ datasources: { db: { url: raw } } });
  try {
    await client.$connect();
    await checkIdentity(client);
    stdout.write("Target verified: ctis_management_qa / ctis_app_qa / 127.0.0.1:5432\n");
    const pending = await pendingMigration(client);
    const counts = await client.$queryRawUnsafe<CountRow[]>(countSql);
    printCounts(counts);
    if (!pending) {
      await verify(client);
      stdout.write("V3.1 already applied. No migration performed.\n");
      return;
    }
    const [version] = await client.$queryRaw<Array<{ version: string }>>`SELECT current_setting('server_version') AS version`;
    stdout.write("PostgreSQL server: " + version.version + "\n");
    const [collisions] = await client.$queryRawUnsafe<Array<{ count: bigint }>>(collisionSql);
    stdout.write("Existing alias/ID collisions: " + collisions.count.toString() + "\n");
    if (collisions.count !== 0n) fail("Existing case-insensitive aliases or IDs collide. Review before migrating.");
    const currentRelations = await client.$queryRawUnsafe<CheckRow[]>(verifySql);
    if (currentRelations.some(row => row.count !== 0n)) fail("Existing V3 foreign-key reconciliation failed.");
    if (mode === "check") {
      stdout.write("READ ONLY PRECHECK PASS. No migration or backup performed.\n");
      return;
    }
    assertInactive();
    if (!stdin.isTTY || !stdout.isTTY) fail("Interactive terminal required.");
    const terminal = createInterface({ input: stdin, output: stdout });
    try {
      if ((await terminal.question('Type "' + confirmation + '" to back up, rehearse and migrate QA: ')).trim() !== confirmation) fail("Cancelled.");
    } finally { terminal.close(); }
    // Verify again after operator confirmation.
    await checkIdentity(client);
    if (!await pendingMigration(client)) fail("Migration state changed; rerun check.");
    assertInactive();
    const before = await client.$queryRawUnsafe<CountRow[]>(countSql);
    const pgEnv: NodeJS.ProcessEnv = {
      ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("PG"))),
      NODE_ENV: "production",
    };
    pgEnv.PGPASSWORD = decodeURIComponent(url.password);
    pgEnv.PGOPTIONS = "-c search_path=public";
    const connection = ["--host=127.0.0.1", "--port=5432", "--username=" + expectedUser, "--dbname=" + expectedDatabase, "--no-password"];
    const backupDir = mkdtempSync(join(homedir(), "ctis-v31-qa-backup-"));
    chmodSync(backupDir, 0o700);
    const backup = join(backupDir, "ctis_management_qa.dump");
    run("pg_dump", [...connection, "--format=custom", "--file=" + backup], pgEnv);
    chmodSync(backup, 0o600);
    if (statSync(backup).size === 0) fail("Empty backup.");
    const listing = spawnSync("pg_restore", ["--list", backup], { stdio: "ignore", env: pgEnv });
    if (listing.error || listing.status !== 0) fail("Backup archive listing failed.");
    stdout.write("BACKUP CREATED: " + backup + "\n");
    const sql = readFileSync(resolve("prisma/migrations", migrationName, "migration.sql"), "utf8");
    const trimmedSql = sql.trimEnd();
    if ((sql.match(/^BEGIN;$/gm) ?? []).length !== 1 ||
        (sql.match(/^COMMIT;$/gm) ?? []).length !== 1 ||
        !trimmedSql.endsWith("\nCOMMIT;")) fail("Migration is not a recognized explicit transaction.");
    // Execute the exact DDL/backfill on QA in a temporary transaction and roll
    // it all back, after checking every foreign key and parent pair.
    const rehearsal = trimmedSql.slice(0, -"COMMIT;".length)
      .replace(/^BEGIN;$/m, "BEGIN;\nSET LOCAL search_path = public;\nSET LOCAL lock_timeout = '5s';\nSET LOCAL statement_timeout = '120s';")
      + `DO $v3_rehearsal$ BEGIN
        IF EXISTS (SELECT 1 FROM (${verifySql}) q WHERE q.count <> 0) THEN
          RAISE EXCEPTION 'V3 rehearsal failed reconciliation';
        END IF;
        IF EXISTS (SELECT 1 FROM (${aliasVerifySql}) a WHERE a.count <> 0) THEN
          RAISE EXCEPTION 'V3.1 rehearsal failed alias registry validation';
        END IF;
      END; $v3_rehearsal$;
      DO $v31_alias_test$
      DECLARE
        first_id TEXT; second_id TEXT; first_option TEXT; second_option TEXT;
        key_base TEXT := 'QA_REHEARSAL_' || upper(md5(txid_current()::text));
      BEGIN
        SELECT id INTO first_id FROM sectors ORDER BY id LIMIT 1;
        SELECT id INTO second_id FROM sectors WHERE id <> first_id ORDER BY id LIMIT 1;
        IF first_id IS NOT NULL AND second_id IS NOT NULL THEN
          UPDATE sectors SET "importAlias"=key_base || '_S1', "badgeTone"='finance' WHERE id=first_id;
          UPDATE sectors SET "importAlias"=key_base || '_S2' WHERE id=first_id;
          IF (SELECT count(*) FROM master_import_aliases WHERE scope='sector' AND "sectorId"=first_id AND alias IN (key_base || '_S1', key_base || '_S2')) <> 2 THEN
            RAISE EXCEPTION 'Sector alias history was not retained';
          END IF;
          BEGIN
            UPDATE sectors SET "importAlias"=key_base || '_S1' WHERE id=second_id;
            RAISE EXCEPTION 'Sector alias conflict was not rejected';
          EXCEPTION WHEN unique_violation THEN NULL;
          END;
        END IF;
        SELECT id INTO first_option FROM reference_options WHERE category='ctis_label' ORDER BY id LIMIT 1;
        SELECT id INTO second_option FROM reference_options WHERE category='ctis_label' AND id <> first_option ORDER BY id LIMIT 1;
        IF first_option IS NOT NULL AND second_option IS NOT NULL THEN
          UPDATE reference_options SET "importAlias"=key_base || '_R1', "badgeTone"='health' WHERE id=first_option;
          UPDATE reference_options SET "importAlias"=key_base || '_R2' WHERE id=first_option;
          IF (SELECT count(*) FROM master_import_aliases WHERE scope='ctis_label' AND "referenceOptionId"=first_option AND alias IN (key_base || '_R1', key_base || '_R2')) <> 2 THEN
            RAISE EXCEPTION 'Reference alias history was not retained';
          END IF;
          BEGIN
            UPDATE reference_options SET "importAlias"=key_base || '_R1' WHERE id=second_option;
            RAISE EXCEPTION 'Reference alias conflict was not rejected';
          EXCEPTION WHEN unique_violation THEN NULL;
          END;
        END IF;
      END; $v31_alias_test$;
      ROLLBACK;\n`;
    stdout.write("Running rollback-only migration rehearsal...\n");
    run("psql", [...connection, "-X", "-v", "ON_ERROR_STOP=1"], pgEnv, rehearsal);
    stdout.write("REHEARSAL PASS (rolled back).\n");
    assertInactive();
    if (!await pendingMigration(client)) fail("Migration state changed; rerun check.");
    run("npx", ["--no-install", "prisma", "migrate", "deploy"], { ...process.env, DATABASE_URL: raw });
    if (await pendingMigration(client)) fail("Migration is still pending.");
    await verify(client);
    const after = await client.$queryRawUnsafe<CountRow[]>(countSql);
    if (before.some(row => after.find(item => item.name === row.name)?.count !== row.count)) {
      fail("Operational row counts changed. Review before starting service; backup retained.");
    }
    stdout.write("MIGRATION PASS. Row counts preserved. Keep backup; build and smoke-test before serving V3.1.\n");
  } finally { await client.$disconnect(); }
}

main().catch(error => {
  // Do not print the Prisma connection URL, raw database exceptions or secrets.
  const message = error instanceof Error && error.message.startsWith("STOP:") ? error.message : "STOP: V3.1 QA operation failed. Inspect local database/tool output.";
  console.error(message);
  process.exitCode = 1;
});
