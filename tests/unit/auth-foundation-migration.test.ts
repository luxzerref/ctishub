import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const migrationPath = fileURLToPath(
  new URL("../../prisma/migrations/20261013070633_ctis_040a_auth_foundation/migration.sql", import.meta.url),
);
const migrationSql = readFileSync(migrationPath, "utf8");

describe("CTIS-040A additive authentication migration", () => {
  it("adds only the compatible User authentication fields", () => {
    expect(migrationSql).toMatch(/ALTER TABLE "users"/);
    expect(migrationSql).toMatch(/ADD COLUMN "passwordHash" TEXT/);
    expect(migrationSql).toMatch(/ADD COLUMN "sessionVersion" INTEGER NOT NULL DEFAULT 0/);
  });

  it("contains no destructive database statements", () => {
    expect(migrationSql).not.toMatch(/\b(DROP|TRUNCATE|DELETE|UPDATE)\b/i);
  });
});
