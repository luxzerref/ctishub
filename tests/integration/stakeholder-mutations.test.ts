import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import {
  createStakeholder,
  setStakeholderArchived,
  StakeholderMutationError,
  updateStakeholder,
} from "@/modules/stakeholders/mutations";

const namespace = `ctis_mutation_${randomUUID().replaceAll("-", "")}`;
let connected = false;
let databaseVerified = false;
let actorId = "";
let sectorId = "";
let stakeholderId = "";

describe("Stakeholder mutations", () => {
  beforeAll(async () => {
    const testDatabaseUrl = process.env.CTIS_TEST_DATABASE_URL;
    if (!testDatabaseUrl) {
      throw new Error("CTIS_TEST_DATABASE_URL is required for database integration tests.");
    }
    const databaseName = decodeURIComponent(new URL(testDatabaseUrl).pathname.replace(/^\/+/, ""));
    if (databaseName !== "ctis_management_test") {
      throw new Error("Integration tests may only use the ctis_management_test database.");
    }

    await prisma.$connect();
    connected = true;
    const [database] = await prisma.$queryRaw<Array<{ databaseName: string }>>`
      SELECT current_database() AS "databaseName"
    `;
    if (database?.databaseName !== "ctis_management_test") {
      throw new Error("Connected database must be ctis_management_test.");
    }
    databaseVerified = true;

    const user = await prisma.user.create({
      data: { email: `${namespace}@example.invalid`, fullName: "Synthetic Mutation Test Operator" },
      select: { id: true },
    });
    actorId = user.id;
    const sector = await prisma.sector.create({
      data: { code: namespace, name: "Synthetic Mutation Test Sector" },
      select: { id: true },
    });
    sectorId = sector.id;
  });

  afterAll(async () => {
    if (!connected) return;
    try {
      if (databaseVerified) {
        if (stakeholderId) {
          await prisma.auditLog.deleteMany({ where: { entityType: "stakeholder", entityId: stakeholderId } });
          await prisma.stakeholder.deleteMany({ where: { id: stakeholderId } });
        }
        if (sectorId) await prisma.sector.deleteMany({ where: { id: sectorId } });
        if (actorId) await prisma.user.deleteMany({ where: { id: actorId } });
      }
    } finally {
      await prisma.$disconnect();
    }
  });

  it("creates and updates a stakeholder with atomic audit and history records", async () => {
    stakeholderId = await createStakeholder({
      code: `${namespace}_org`,
      name: "Synthetic Mutation Organization",
      status: "interested",
      sectorId,
      submittedAt: new Date("2026-01-01T00:00:00.000Z"),
    }, actorId);

    expect(await prisma.stakeholder.findUnique({ where: { id: stakeholderId } })).toMatchObject({
      code: `${namespace}_org`,
      status: "interested",
      sectorId,
    });

    expect(await updateStakeholder(stakeholderId, {
      status: "active",
      notes: "Synthetic update note",
    }, actorId)).toBe(true);

    const audit = await prisma.auditLog.findMany({
      where: { entityType: "stakeholder", entityId: stakeholderId },
      orderBy: { createdAt: "asc" },
      select: { action: true, actorId: true, details: true },
    });
    expect(audit.map(({ action }) => action)).toEqual(["stakeholder.created", "stakeholder.updated"]);
    expect(audit.every(({ actorId: loggedActor }) => loggedActor === actorId)).toBe(true);
    expect(JSON.stringify(audit)).not.toContain("Synthetic update note");

    const history = await prisma.stakeholderActivity.findMany({
      where: { stakeholderId },
      select: { description: true },
    });
    expect(history).toHaveLength(2);
  });

  it("keeps full dates on unrelated edits and changes precision only on explicit input", async () => {
    const previousDate = new Date("2026-08-17T00:00:00.000Z");
    expect(await updateStakeholder(stakeholderId, {
      submittedAt: previousDate,
    }, actorId)).toBe(true);
    const { parseStakeholderMutation } = await import("@/modules/stakeholders/mutations");
    expect(await updateStakeholder(stakeholderId,
      parseStakeholderMutation({ notes: "Changed without touching date" }, true), actorId)).toBe(true);
    const unchanged = await prisma.stakeholder.findUniqueOrThrow({
      where: { id: stakeholderId },
      select: { submittedAt: true, submittedAtPrecision: true },
    });
    expect(unchanged.submittedAt?.toISOString()).toBe("2026-08-17T00:00:00.000Z");
    expect(unchanged.submittedAtPrecision).toBe("day");

    // Choosing only 2026 explicitly removes day-level precision.
    expect(await updateStakeholder(stakeholderId,
      parseStakeholderMutation({ submitted_at: "2026" }, true), actorId)).toBe(true);
    const byYear = await prisma.stakeholder.findUniqueOrThrow({
      where: { id: stakeholderId },
      select: { submittedAt: true, submittedAtPrecision: true },
    });
    expect(byYear.submittedAt?.toISOString()).toBe("2026-01-01T00:00:00.000Z");
    expect(byYear.submittedAtPrecision).toBe("year");

    // Confirming January 1 as a real date records day precision separately.
    expect(await updateStakeholder(stakeholderId,
      parseStakeholderMutation({ submitted_at: "2026-01-01" }, true), actorId)).toBe(true);
    const exact = await prisma.stakeholder.findUniqueOrThrow({
      where: { id: stakeholderId },
      select: { submittedAt: true, submittedAtPrecision: true },
    });
    expect(exact.submittedAt?.toISOString()).toBe("2026-01-01T00:00:00.000Z");
    expect(exact.submittedAtPrecision).toBe("day");
  });

  it("rejects duplicate codes and names without changing the existing record", async () => {
    const existing = await prisma.stakeholder.findUniqueOrThrow({ where: { id: stakeholderId } });
    await expect(createStakeholder({
      code: existing.code,
      name: "Another Synthetic Name",
      status: "active",
    }, actorId)).rejects.toMatchObject({ code: "DUPLICATE_CODE" });
    await expect(createStakeholder({
      code: `${namespace}_other`,
      name: existing.name.toUpperCase(),
      status: "active",
    }, actorId)).rejects.toMatchObject({ code: "DUPLICATE_NAME" });
    expect(await prisma.stakeholder.count({ where: { code: { startsWith: namespace } } })).toBe(1);
  });

  it("archives and restores without deleting the stakeholder or duplicating audit entries", async () => {
    expect(await setStakeholderArchived(stakeholderId, true, actorId)).toBe(true);
    expect(await setStakeholderArchived(stakeholderId, true, actorId)).toBe(true);
    expect((await prisma.stakeholder.findUniqueOrThrow({ where: { id: stakeholderId } })).archivedAt).not.toBeNull();
    expect(await setStakeholderArchived(stakeholderId, false, actorId)).toBe(true);
    expect((await prisma.stakeholder.findUniqueOrThrow({ where: { id: stakeholderId } })).archivedAt).toBeNull();
    expect(await prisma.auditLog.count({
      where: { entityType: "stakeholder", entityId: stakeholderId, action: { startsWith: "stakeholder.archived" } },
    })).toBe(1);
    expect(await prisma.auditLog.count({
      where: { entityType: "stakeholder", entityId: stakeholderId, action: "stakeholder.restored" },
    })).toBe(1);
  });

  it("surfaces validation errors without persisting a record", async () => {
    await expect(createStakeholder({
      code: `${namespace}_invalid`,
      name: "Invalid dates",
      status: "active",
      submittedAt: new Date("2026-02-02T00:00:00.000Z"),
      implementedAt: new Date("2026-02-01T00:00:00.000Z"),
    }, actorId)).rejects.toBeInstanceOf(StakeholderMutationError);
    expect(await prisma.stakeholder.count({ where: { code: `${namespace}_invalid` } })).toBe(0);
  });
});
