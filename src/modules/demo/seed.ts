import { Prisma, type PrismaClient } from "@prisma/client";

const sectorFixtures = [
  { code: "SECTOR-01", name: "Demo Sector - Aurora" },
  { code: "SECTOR-02", name: "Demo Sector - Comet" },
  { code: "SECTOR-03", name: "Demo Sector - Nebula" },
  { code: "SECTOR-04", name: "Demo Sector - Orbit" },
  { code: "SECTOR-05", name: "Demo Sector - Pulsar" },
] as const;

const stageFixtures = [
  { code: "DEMO-01", name: "DEMO - Intake", sortOrder: 10 },
  { code: "DEMO-02", name: "DEMO - Review", sortOrder: 20 },
  { code: "DEMO-03", name: "DEMO - Validation", sortOrder: 30 },
  { code: "DEMO-04", name: "DEMO - Handover", sortOrder: 40 },
] as const;

const organizationNames = [
  "Aster Vale Research Cooperative",
  "Blue Comet Civic Laboratory",
  "Copper Moon Digital Guild",
  "Dawn Harbor Systems Collective",
  "Echo Pine Technology Forum",
  "Fable Ridge Network Society",
  "Glass Orbit Innovation Group",
  "Harborlight Data Cooperative",
  "Indigo Grove Cyber Atelier",
  "Juniper Sky Research Circle",
  "Keystone Meteor Systems",
  "Lumen Field Technology Guild",
  "Maple Signal Civic Lab",
  "Northstar Willow Cooperative",
  "Opal Current Digital Society",
  "Paper Kite Research Forum",
  "Quiet River Systems Group",
  "Red Fern Network Collective",
  "Silver Arc Technology Circle",
  "Tidal Lantern Innovation Lab",
  "Umber Cloud Research Guild",
  "Velvet Circuit Civic Forum",
  "Winterglass Data Society",
  "Xenon Meadow Systems Circle",
  "Yellow Finch Digital Cooperative",
] as const;

const stagesByRecord = [0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 0, 1, 2, 3, 0, 1, 2, 3] as const;

export type DemoSeedResult = {
  sectorsCreated: number;
  stakeholdersCreated: number;
  workflowCreated: boolean;
  versionCreated: boolean;
  stagesCreated: number;
  instancesCreated: number;
};

function buildCode(namespace: string, suffix: string): string {
  return `${namespace}-${suffix}`;
}

function assertSame<T extends object>(entity: string, actual: T, expected: Partial<T>): void {
  if (Object.entries(expected).some(([key, value]) => actual[key as keyof T] !== value)) {
    throw new Error(`Demo seed collision detected for ${entity}; existing data was not changed.`);
  }
}

export async function seedDemoData(
  client: PrismaClient,
  namespace = "DEMO",
): Promise<DemoSeedResult> {
  const normalizedNamespace = namespace.trim().toUpperCase();
  if (!/^[A-Z0-9_-]{2,24}$/.test(normalizedNamespace)) {
    throw new Error("Demo seed namespace must be 2-24 letters, numbers, underscores, or hyphens.");
  }

  return client.$transaction(
    async (transaction) => {
      const result: DemoSeedResult = {
        sectorsCreated: 0,
        stakeholdersCreated: 0,
        workflowCreated: false,
        versionCreated: false,
        stagesCreated: 0,
        instancesCreated: 0,
      };
      const sectors = [];

      for (const sectorFixture of sectorFixtures) {
        const code = buildCode(normalizedNamespace, sectorFixture.code);
        const expected = {
          code,
          name: `${normalizedNamespace} ${sectorFixture.name}`,
          description: "Fictional demonstration sector; not an approved organizational master.",
          isActive: true,
        };
        const existing = await transaction.sector.findUnique({ where: { code } });
        if (existing) {
          assertSame("sector", existing, expected);
          sectors.push(existing);
          continue;
        }
        const created = await transaction.sector.create({ data: expected });
        sectors.push(created);
        result.sectorsCreated += 1;
      }

      const workflowCode = buildCode(normalizedNamespace, "WORKFLOW");
      const expectedWorkflow = {
        code: workflowCode,
        name: `${normalizedNamespace} DEMO ONLY - CTIS workflow`,
        isActive: true,
        description: "Synthetic demonstration workflow. Not an official CTIS SOP.",
      };
      const existingWorkflow = await transaction.workflowDefinition.findUnique({ where: { code: workflowCode } });
      const workflow = existingWorkflow
        ? existingWorkflow
        : await transaction.workflowDefinition.create({ data: expectedWorkflow });
      if (existingWorkflow) {
        assertSame("workflow definition", existingWorkflow, expectedWorkflow);
      } else {
        result.workflowCreated = true;
      }

      const versionNumber = "demo-v1";
      const existingVersion = await transaction.workflowVersion.findUnique({
        where: { workflowDefinitionId_version: { workflowDefinitionId: workflow.id, version: versionNumber } },
      });
      const expectedVersion = {
        workflowDefinitionId: workflow.id,
        version: versionNumber,
        name: `${normalizedNamespace} DEMO ONLY`,
        description: "Synthetic stages for local demonstration only; not an approved business process.",
        isPublished: true,
      };
      const version = existingVersion
        ? existingVersion
        : await transaction.workflowVersion.create({ data: expectedVersion });
      if (existingVersion) {
        assertSame("workflow version", existingVersion, expectedVersion);
      } else {
        result.versionCreated = true;
      }

      const stages = [];
      for (const stageFixture of stageFixtures) {
        const code = buildCode(normalizedNamespace, stageFixture.code);
        const expected = {
          workflowVersionId: version.id,
          code,
          name: `${normalizedNamespace} ${stageFixture.name}`,
          sortOrder: stageFixture.sortOrder,
        };
        const existing = await transaction.workflowStage.findUnique({
          where: { workflowVersionId_code: { workflowVersionId: version.id, code } },
        });
        if (existing) {
          assertSame("workflow stage", existing, expected);
          stages.push(existing);
          continue;
        }
        const created = await transaction.workflowStage.create({ data: expected });
        stages.push(created);
        result.stagesCreated += 1;
      }

      for (let index = 0; index < organizationNames.length; index += 1) {
        const ordinal = index + 1;
        const suffix = String(ordinal).padStart(3, "0");
        const code = buildCode(normalizedNamespace, `STAKEHOLDER-${suffix}`);
        const sector = sectors[index % sectors.length]!;
        const expected = {
          code,
          name: `${normalizedNamespace} ${organizationNames[index]}`,
          legalName: null,
          stakeholderType: "organization",
          sectorId: sector.id,
          status: "active",
          notes: `Fictional demo record ${normalizedNamespace}-${suffix}; not operational data.`,
        };
        const existing = await transaction.stakeholder.findUnique({ where: { code } });
        const stakeholder = existing
          ? existing
          : await transaction.stakeholder.create({ data: expected });
        if (existing) {
          assertSame("stakeholder", existing, expected);
        } else {
          result.stakeholdersCreated += 1;
        }

        const stage = stages[stagesByRecord[index]!]!;
        const existingInstance = await transaction.stakeholderWorkflowInstance.findFirst({
          where: { stakeholderId: stakeholder.id, workflowVersionId: version.id },
        });
        if (existingInstance) {
          if (existingInstance.currentStageId !== stage.id || existingInstance.status !== "active") {
            throw new Error("Demo seed collision detected for workflow instance; existing data was not changed.");
          }
          continue;
        }

        const instance = await transaction.stakeholderWorkflowInstance.create({
          data: {
            stakeholderId: stakeholder.id,
            workflowVersionId: version.id,
            currentStageId: stage.id,
            status: "active",
            notes: "DEMO ONLY - synthetic workflow instance; not an official CTIS SOP.",
          },
        });
        await transaction.stakeholderStageEvent.create({
          data: {
            workflowInstanceId: instance.id,
            stageId: stage.id,
            action: "demo_seed_initialized",
            details: {
              demo: true,
              namespace: normalizedNamespace,
              stakeholder_code: code,
              note: "Synthetic demonstration state; not an official CTIS SOP.",
            } satisfies Prisma.InputJsonObject,
          },
        });
        result.instancesCreated += 1;
      }

      return result;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}
