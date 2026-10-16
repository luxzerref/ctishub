import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import { getDashboardSummary } from "@/modules/dashboard/summary";
import { seedDemoData } from "@/modules/demo/seed";
import { getStakeholderProgress } from "@/modules/stakeholders/read";

const namespace = `CTISIT_${randomUUID().replaceAll("-", "").slice(0, 16)}`.toUpperCase();
const collisionNamespace = `CTISC_${randomUUID().replaceAll("-", "").slice(0, 12)}`.toUpperCase();
let connected = false;
let databaseVerified = false;
let collisionStakeholderId = "";

describe("isolated synthetic demo seed", () => {
  beforeAll(async () => {
    const testDatabaseUrl = process.env.CTIS_TEST_DATABASE_URL;
    if (!testDatabaseUrl) {
      throw new Error("CTIS_TEST_DATABASE_URL is required for database integration tests.");
    }

    const configuredDatabase = decodeURIComponent(new URL(testDatabaseUrl).pathname.replace(/^\/+/, ""));
    if (configuredDatabase !== "ctis_management_test") {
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
  });

  afterAll(async () => {
    if (!connected) {
      return;
    }

    try {
      if (databaseVerified) {
        if (collisionStakeholderId) {
          await prisma.stakeholder.deleteMany({ where: { id: collisionStakeholderId } });
        }
        const stakeholders = await prisma.stakeholder.findMany({
          where: { code: { startsWith: `${namespace}-STAKEHOLDER-` } },
          select: { id: true },
        });
        const stakeholderIds = stakeholders.map(({ id }) => id);
        const workflow = await prisma.workflowDefinition.findUnique({
          where: { code: `${namespace}-WORKFLOW` },
          select: { id: true, versions: { select: { id: true } } },
        });
        const versionIds = workflow?.versions.map(({ id }) => id) ?? [];
        const instances = stakeholderIds.length
          ? await prisma.stakeholderWorkflowInstance.findMany({
              where: {
                stakeholderId: { in: stakeholderIds },
                workflowVersionId: { in: versionIds },
              },
              select: { id: true },
            })
          : [];
        const instanceIds = instances.map(({ id }) => id);

        if (instanceIds.length) {
          await prisma.stakeholderStageEvent.deleteMany({
            where: { workflowInstanceId: { in: instanceIds } },
          });
        }
        if (stakeholderIds.length) {
          await prisma.stakeholderWorkflowInstance.deleteMany({
            where: { id: { in: instanceIds } },
          });
          await prisma.stakeholder.deleteMany({ where: { id: { in: stakeholderIds } } });
        }
        if (versionIds.length) {
          await prisma.workflowVersion.deleteMany({ where: { id: { in: versionIds } } });
        }
        if (workflow) {
          await prisma.workflowDefinition.deleteMany({ where: { id: workflow.id } });
        }
        await prisma.sector.deleteMany({
          where: { code: { startsWith: `${namespace}-SECTOR-` } },
        });
      }
    } finally {
      await prisma.$disconnect();
    }
  });

  it("creates 25 synthetic stakeholders and is idempotent without overwriting records", async () => {
    const first = await seedDemoData(prisma, namespace);
    expect(first).toMatchObject({
      sectorsCreated: 10,
      stakeholdersCreated: 25,
      workflowCreated: true,
      versionCreated: true,
      stagesCreated: 4,
      instancesCreated: 25,
      milestonesCreated: 75,
      ndasCreated: 20,
      approvalsCreated: 20,
      ipAssetsCreated: 25,
      whitelistRequestsCreated: 25,
      csirtsCreated: 9,
      activitiesCreated: 50,
    });

    const second = await seedDemoData(prisma, namespace);
    expect(Object.values(second).every((value) => value === 0 || value === false)).toBe(true);

    const stakeholders = await prisma.stakeholder.findMany({
      where: { code: { startsWith: `${namespace}-STAKEHOLDER-` } },
      select: {
        code: true,
        name: true,
        status: true,
        notes: true,
        sector: { select: { code: true } },
        workflowInstances: {
          select: {
            status: true,
            currentStage: { select: { code: true, name: true } },
            workflowVersion: { select: { name: true, description: true } },
          },
        },
      },
      orderBy: { code: "asc" },
    });

    expect(stakeholders).toHaveLength(25);
    expect(new Set(stakeholders.map(({ sector }) => sector?.code)).size).toBe(10);
    expect(new Set(stakeholders.map(({ status }) => status))).toEqual(
      new Set(["active", "expired", "in_progress", "queued", "interested"]),
    );
    expect(stakeholders.every(({ notes }) => notes?.includes("Fictional demo record"))).toBe(true);
    expect(
      stakeholders.every(({ workflowInstances }) => {
        const instance = workflowInstances[0];
        return (
          instance?.status === "active" &&
          instance.currentStage?.name.startsWith(`${namespace} DEMO -`) &&
          instance.workflowVersion.name?.includes("DEMO ONLY") &&
          instance.workflowVersion.description?.includes("not an approved business process")
        );
      }),
    ).toBe(true);
    expect(
      await prisma.user.count({ where: { email: { startsWith: `${namespace}@` } } }),
    ).toBe(0);
    expect(
      await prisma.role.findUnique({ where: { code: `${namespace}-ROLE` } }),
    ).toBeNull();
    expect(await prisma.permission.count({ where: { code: { startsWith: namespace } } })).toBe(0);
    expect(await prisma.stakeholderNda.count({
      where: { stakeholder: { code: { startsWith: `${namespace}-STAKEHOLDER-` } } },
    })).toBe(20);
    expect(await prisma.stakeholderIpAsset.count({
      where: { stakeholder: { code: { startsWith: `${namespace}-STAKEHOLDER-` } } },
    })).toBe(25);
    expect(await prisma.stakeholderCsirt.count({
      where: { stakeholder: { code: { startsWith: `${namespace}-STAKEHOLDER-` } } },
    })).toBe(9);
    expect(await prisma.stakeholderActivity.count({
      where: { stakeholder: { code: { startsWith: `${namespace}-STAKEHOLDER-` } } },
    })).toBe(50);

    const sectorId = await prisma.sector.findUniqueOrThrow({
      where: { code: `${namespace}-SECTOR-01` },
      select: { id: true },
    });
    const summary = await getDashboardSummary(
      {
        sectorId: sectorId.id,
        sectorUnassigned: false,
        stakeholderId: null,
        stakeholderStatus: null,
        stageId: null,
        workflowVersionId: null,
      },
      prisma,
    );
    expect(summary.stakeholders?.total).toBe(3);
    expect(summary.stakeholders?.by_sector).toEqual([
      {
        sector_id: sectorId.id,
        sector_code: `${namespace}-SECTOR-01`,
        sector_name: `${namespace} Keuangan`,
        count: 3,
      },
    ]);
    expect(
      summary.stakeholders?.workflow_progress.find(({ workflow_code }) => workflow_code === `${namespace}-WORKFLOW`)
        ?.stages.reduce((total, stage) => total + stage.stakeholder_count, 0),
    ).toBe(3);

    const firstStakeholder = await prisma.stakeholder.findUniqueOrThrow({
      where: { code: `${namespace}-STAKEHOLDER-001` },
      select: { id: true },
    });
    const progress = await getStakeholderProgress(firstStakeholder.id);
    expect(progress?.workflow_instances[0]).toMatchObject({
      workflow_code: `${namespace}-WORKFLOW`,
      is_demo: true,
      current_stage: { label: `${namespace} DEMO - Intake` },
      events: [{ action: "demo_seed_initialized", stage_label: `${namespace} DEMO - Intake` }],
    });
    expect(progress?.milestones).toHaveLength(3);
    expect(progress?.milestones.every(({ is_demo }) => is_demo)).toBe(true);
    expect(progress?.workflow_instances[0]?.events[0]).not.toHaveProperty("details");
  });

  it("aborts the transaction rather than changing a colliding pre-existing Stakeholder", async () => {
    const preexisting = await prisma.stakeholder.create({
      data: {
        code: `${collisionNamespace}-STAKEHOLDER-001`,
        name: "Pre-existing synthetic record",
        notes: "Must not be overwritten by the demo seed.",
      },
      select: { id: true, code: true, name: true, notes: true },
    });
    collisionStakeholderId = preexisting.id;

    await expect(seedDemoData(prisma, collisionNamespace)).rejects.toThrow(
      "Demo seed collision detected for stakeholder; existing data was not changed.",
    );

    expect(
      await prisma.stakeholder.findUnique({ where: { id: collisionStakeholderId } }),
    ).toMatchObject(preexisting);
    expect(
      await prisma.sector.count({ where: { code: { startsWith: `${collisionNamespace}-SECTOR-` } } }),
    ).toBe(0);
    expect(
      await prisma.workflowDefinition.findUnique({ where: { code: `${collisionNamespace}-WORKFLOW` } }),
    ).toBeNull();
  });
});
