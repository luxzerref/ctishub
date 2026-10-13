import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Prisma, PrismaClient } from "@prisma/client";

const expectedDatabaseName = "ctis_management_test";
const namespace = `ctis_it_${randomUUID().replaceAll("-", "")}`;

function getTestDatabaseUrl(): string {
  const value = process.env.CTIS_TEST_DATABASE_URL;
  if (!value) {
    throw new Error("CTIS_TEST_DATABASE_URL is required for database integration tests.");
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(value);
  } catch {
    throw new Error("CTIS_TEST_DATABASE_URL must be a valid PostgreSQL URL.");
  }

  if (!["postgres:", "postgresql:"].includes(parsedUrl.protocol)) {
    throw new Error("CTIS_TEST_DATABASE_URL must use the PostgreSQL protocol.");
  }

  const databaseName = decodeURIComponent(parsedUrl.pathname.replace(/^\/+/, ""));
  if (databaseName !== expectedDatabaseName) {
    throw new Error(`Integration tests may only use the ${expectedDatabaseName} database.`);
  }

  if (value === process.env.DATABASE_URL) {
    throw new Error("Integration tests require credentials separate from DATABASE_URL.");
  }

  if (process.env.DATABASE_URL) {
    let developmentUrl: URL;
    try {
      developmentUrl = new URL(process.env.DATABASE_URL);
    } catch (error) {
      throw new Error("DATABASE_URL must be valid to verify separate integration-test credentials.", {
        cause: error,
      });
    }

    if (decodeURIComponent(developmentUrl.pathname.replace(/^\/+/, "")) === databaseName) {
      throw new Error("Integration tests must not use the development database.");
    }
    if (developmentUrl.username === parsedUrl.username) {
      throw new Error("Integration tests require a PostgreSQL test role separate from DATABASE_URL.");
    }
  }

  return value;
}

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: getTestDatabaseUrl(),
    },
  },
});

let connected = false;
let databaseVerified = false;
let testUserId = "";
let testRoleId = "";
let testPermissionId = "";
let testSectorId = "";
let testStakeholderId = "";
let testWorkflowDefinitionId = "";
let testWorkflowVersionId = "";
let testStageAId = "";
let testStageBId = "";
let testWorkflowInstanceId = "";
let testAuditLogId = "";

describe("PostgreSQL database integration", () => {
  beforeAll(async () => {
    await prisma.$connect();
    connected = true;

    const databases = await prisma.$queryRaw<Array<{ databaseName: string }>>`
      SELECT current_database() AS "databaseName"
    `;
    if (databases[0]?.databaseName !== expectedDatabaseName) {
      throw new Error(`Connected database must be ${expectedDatabaseName}.`);
    }
    databaseVerified = true;

    const user = await prisma.user.create({
      data: {
        email: `${namespace}@example.invalid`,
        fullName: "Synthetic Integration User",
      },
    });
    testUserId = user.id;

    const role = await prisma.role.create({
      data: {
        code: `${namespace}_role`,
        name: "Synthetic Integration Role",
      },
    });
    testRoleId = role.id;

    const permission = await prisma.permission.create({
      data: {
        code: `${namespace}:test`,
        name: "Synthetic Integration Permission",
      },
    });
    testPermissionId = permission.id;

    const sector = await prisma.sector.create({
      data: {
        code: `${namespace}_sector`,
        name: "Synthetic Integration Sector",
      },
    });
    testSectorId = sector.id;

    const stakeholder = await prisma.stakeholder.create({
      data: {
        code: `${namespace}_stakeholder`,
        name: "Synthetic Integration Stakeholder",
        sectorId: sector.id,
        createdById: user.id,
      },
    });
    testStakeholderId = stakeholder.id;

    const workflowDefinition = await prisma.workflowDefinition.create({
      data: {
        code: `${namespace}_workflow`,
        name: "Synthetic Integration Workflow",
      },
    });
    testWorkflowDefinitionId = workflowDefinition.id;

    const workflowVersion = await prisma.workflowVersion.create({
      data: {
        workflowDefinitionId: workflowDefinition.id,
        version: "test-version-1",
      },
    });
    testWorkflowVersionId = workflowVersion.id;

    const workflowVersion2 = await prisma.workflowVersion.create({
      data: {
        workflowDefinitionId: workflowDefinition.id,
        version: "test-version-2",
      },
    });

    const stageA = await prisma.workflowStage.create({
      data: {
        workflowVersionId: workflowVersion.id,
        code: `${namespace}_stage_a`,
        name: "Synthetic Test Stage A",
      },
    });
    testStageAId = stageA.id;

    const stageB = await prisma.workflowStage.create({
      data: {
        workflowVersionId: workflowVersion.id,
        code: `${namespace}_stage_b`,
        name: "Synthetic Test Stage B",
      },
    });
    testStageBId = stageB.id;

    await prisma.workflowTransition.create({
      data: {
        workflowVersionId: workflowVersion.id,
        fromStageId: stageA.id,
        toStageId: stageB.id,
      },
    });

    const workflowInstance = await prisma.stakeholderWorkflowInstance.create({
      data: {
        stakeholderId: stakeholder.id,
        workflowVersionId: workflowVersion.id,
        currentStageId: stageA.id,
        createdById: user.id,
      },
    });
    testWorkflowInstanceId = workflowInstance.id;

    await prisma.stakeholderStageEvent.create({
      data: {
        workflowInstanceId: workflowInstance.id,
        stageId: stageA.id,
        actorId: user.id,
        action: "synthetic-test-event",
        details: { testRun: namespace },
      },
    });

    const auditLog = await prisma.auditLog.create({
      data: {
        actorId: user.id,
        action: "synthetic-integration-test",
        entityType: "integration_test",
        entityId: namespace,
        details: { testRun: namespace },
      },
    });
    testAuditLogId = auditLog.id;

    expect(workflowVersion2.workflowDefinitionId).toBe(workflowDefinition.id);
  });

  afterAll(async () => {
    if (!connected) {
      return;
    }

    try {
      if (!databaseVerified) {
        return;
      }

      await prisma.auditLog.deleteMany({
        where: { entityId: namespace },
      });
      await prisma.stakeholder.deleteMany({
        where: { code: { startsWith: namespace } },
      });
      await prisma.workflowDefinition.deleteMany({
        where: { code: { startsWith: namespace } },
      });
      await prisma.sector.deleteMany({
        where: { code: { startsWith: namespace } },
      });
      await prisma.user.deleteMany({
        where: { email: { startsWith: namespace } },
      });
      await prisma.role.deleteMany({
        where: { code: { startsWith: namespace } },
      });
      await prisma.permission.deleteMany({
        where: { code: { startsWith: namespace } },
      });
    } finally {
      await prisma.$disconnect();
    }
  });

  it("persists User/Role/Permission relations and rejects duplicate join keys", async () => {
    await prisma.userRole.create({
      data: { userId: testUserId, roleId: testRoleId },
    });
    await prisma.rolePermission.create({
      data: { roleId: testRoleId, permissionId: testPermissionId },
    });

    const user = await prisma.user.findUniqueOrThrow({
      where: { id: testUserId },
      include: { roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } } },
    });
    expect(user.roles[0]?.role.permissions[0]?.permission.code).toBe(`${namespace}:test`);

    await expect(
      prisma.userRole.create({
        data: { userId: testUserId, roleId: testRoleId },
      }),
    ).rejects.toMatchObject<Partial<Prisma.PrismaClientKnownRequestError>>({ code: "P2002" });

    await expect(
      prisma.rolePermission.create({
        data: { roleId: testRoleId, permissionId: testPermissionId },
      }),
    ).rejects.toMatchObject<Partial<Prisma.PrismaClientKnownRequestError>>({ code: "P2002" });
  });

  it("enforces user uniqueness and foreign keys", async () => {
    await expect(
      prisma.user.create({
        data: {
          email: `${namespace}@example.invalid`,
          fullName: "Duplicate Synthetic User",
        },
      }),
    ).rejects.toMatchObject<Partial<Prisma.PrismaClientKnownRequestError>>({ code: "P2002" });

    await expect(
      prisma.userRole.create({
        data: { userId: testUserId, roleId: `${namespace}_missing_role` },
      }),
    ).rejects.toMatchObject<Partial<Prisma.PrismaClientKnownRequestError>>({ code: "P2003" });
  });

  it("relates Stakeholder to Sector and enforces sector uniqueness", async () => {
    const stakeholder = await prisma.stakeholder.findUniqueOrThrow({
      where: { id: testStakeholderId },
      include: { sector: true },
    });
    expect(stakeholder.sector?.id).toBe(testSectorId);

    await expect(
      prisma.sector.create({
        data: {
          code: `${namespace}_sector`,
          name: "Duplicate Synthetic Sector",
        },
      }),
    ).rejects.toMatchObject<Partial<Prisma.PrismaClientKnownRequestError>>({ code: "P2002" });

    await expect(
      prisma.stakeholder.create({
        data: {
          code: `${namespace}_invalid_stakeholder`,
          name: "Synthetic Invalid Stakeholder",
          sectorId: `${namespace}_missing_sector`,
        },
      }),
    ).rejects.toMatchObject<Partial<Prisma.PrismaClientKnownRequestError>>({ code: "P2003" });
  });

  it("keeps workflow versions distinct and connects stages, transitions, instances, and events", async () => {
    const workflow = await prisma.workflowDefinition.findUniqueOrThrow({
      where: { id: testWorkflowDefinitionId },
      include: {
        versions: {
          include: {
            stages: true,
            transitions: true,
          },
        },
      },
    });
    expect(workflow.versions).toHaveLength(2);
    expect(workflow.versions.find((version) => version.id === testWorkflowVersionId)?.stages).toHaveLength(2);
    const versionOne = workflow.versions.find((version) => version.id === testWorkflowVersionId);
    expect(versionOne?.transitions).toHaveLength(1);
    expect(versionOne?.transitions[0]).toMatchObject({
      fromStageId: testStageAId,
      toStageId: testStageBId,
    });

    await expect(
      prisma.workflowVersion.create({
        data: {
          workflowDefinitionId: testWorkflowDefinitionId,
          version: "test-version-1",
        },
      }),
    ).rejects.toMatchObject<Partial<Prisma.PrismaClientKnownRequestError>>({ code: "P2002" });

    const instance = await prisma.stakeholderWorkflowInstance.findUniqueOrThrow({
      where: { id: testWorkflowInstanceId },
      include: { currentStage: true, stageEvents: true },
    });
    expect(instance.currentStage?.id).toBe(testStageAId);
    expect(instance.stageEvents).toHaveLength(1);

    await expect(
      prisma.stakeholderStageEvent.create({
        data: {
          workflowInstanceId: testWorkflowInstanceId,
          stageId: `${namespace}_missing_stage`,
          action: "synthetic-invalid-test-event",
        },
      }),
    ).rejects.toMatchObject<Partial<Prisma.PrismaClientKnownRequestError>>({ code: "P2003" });
  });

  it("relates AuditLog to its actor", async () => {
    const auditLog = await prisma.auditLog.findUniqueOrThrow({
      where: { id: testAuditLogId },
      include: { actor: true },
    });
    expect(auditLog.actor?.id).toBe(testUserId);
    expect(auditLog.entityId).toBe(namespace);
  });
});
