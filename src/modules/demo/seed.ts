import { Prisma, type PrismaClient } from "@prisma/client";

const sectorFixtures = [
  "Keuangan",
  "Teknologi",
  "Energi",
  "Pemerintah Daerah",
  "Transportasi",
  "Pertahanan",
  "Kesehatan",
  "Industri",
  "Keamanan Siber",
  "Pendidikan",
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

const stakeholderStatuses = ["active", "expired", "in_progress", "queued", "interested"] as const;
const stagesByRecord = [0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 0, 1, 2, 3, 0, 1, 2, 3] as const;
const demoPicNames = ["Ari Senja", "Bima Langit", "Citra Purnama", "Dara Mentari", "Eka Cakrawala"] as const;
const demoDate = (value: string) => new Date(`${value}T00:00:00.000Z`);
const demoDateTime = (value: string) => new Date(`${value}T09:00:00.000Z`);

export type DemoSeedResult = {
  sectorsCreated: number;
  stakeholdersCreated: number;
  workflowCreated: boolean;
  versionCreated: boolean;
  stagesCreated: number;
  instancesCreated: number;
  milestonesCreated: number;
  ndasCreated: number;
  approvalsCreated: number;
  ipAssetsCreated: number;
  whitelistRequestsCreated: number;
  csirtsCreated: number;
  activitiesCreated: number;
};

function buildCode(namespace: string, suffix: string): string {
  return `${namespace}-${suffix}`;
}

function assertSame<T extends object>(entity: string, actual: T, expected: Partial<T>): void {
  if (Object.entries(expected).some(([key, value]) => {
    const actualValue = actual[key as keyof T];
    return value instanceof Date && actualValue instanceof Date
      ? actualValue.getTime() !== value.getTime()
      : actualValue !== value;
  })) {
    throw new Error(`Demo seed collision detected for ${entity}; existing data was not changed.`);
  }
}

export async function seedDemoData(client: PrismaClient, namespace = "DEMO"): Promise<DemoSeedResult> {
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
        milestonesCreated: 0,
        ndasCreated: 0,
        approvalsCreated: 0,
        ipAssetsCreated: 0,
        whitelistRequestsCreated: 0,
        csirtsCreated: 0,
        activitiesCreated: 0,
      };
      const sectors = [];

      for (let index = 0; index < sectorFixtures.length; index += 1) {
        const label = sectorFixtures[index]!;
        const suffix = String(index + 1).padStart(2, "0");
        const code = buildCode(normalizedNamespace, `SECTOR-${suffix}`);
        const expected = {
          code,
          name: `${normalizedNamespace} ${label}`,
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
        const dateSuffix = String((index % 9) + 1).padStart(2, "0");
        const status = stakeholderStatuses[index % stakeholderStatuses.length]!;
        const expected = {
          code,
          name: `${normalizedNamespace} ${organizationNames[index]}`,
          legalName: null,
          stakeholderType: "organization",
          sectorId: sector.id,
          status,
          notes: `Fictional demo record ${normalizedNamespace}-${suffix}; not operational data.`,
          picName: demoPicNames[index % demoPicNames.length]!,
          isDemo: true,
          submittedAt: demoDate(`2025-${String((index % 12) + 1).padStart(2, "0")}-${dateSuffix}`),
          implementedAt: index % 4 === 0 ? null : demoDate(`2026-${String((index % 9) + 1).padStart(2, "0")}-${dateSuffix}`),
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
        } else {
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

        for (let milestoneIndex = 0; milestoneIndex < 3; milestoneIndex += 1) {
          const milestoneTitle = `${normalizedNamespace} DEMO milestone ${milestoneIndex + 1}`;
          const existingMilestone = await transaction.stakeholderMilestone.findFirst({
            where: { stakeholderId: stakeholder.id, title: milestoneTitle },
          });
          if (existingMilestone) {
            assertSame("milestone", existingMilestone, {
              stakeholderId: stakeholder.id,
              title: milestoneTitle,
              description: "Synthetic example only; validate actual milestone definitions against SOP-001.",
              status: milestoneIndex < stagesByRecord[index]! ? "completed" : "planned",
              isDemo: true,
            });
            continue;
          }
          await transaction.stakeholderMilestone.create({
            data: {
              stakeholderId: stakeholder.id,
              title: milestoneTitle,
              description: "Synthetic example only; validate actual milestone definitions against SOP-001.",
              status: milestoneIndex < stagesByRecord[index]! ? "completed" : "planned",
              isDemo: true,
              dueAt: demoDate(`2026-${String(milestoneIndex + 1).padStart(2, "0")}-15`),
              completedAt: milestoneIndex < stagesByRecord[index]! ? demoDate(`2026-${String(milestoneIndex + 1).padStart(2, "0")}-12`) : null,
            },
          });
          result.milestonesCreated += 1;
        }

        if (index % 5 !== 4) {
          const expiresAt = index % 3 === 0 ? demoDate("2025-12-31") : demoDate("2027-12-31");
          const ndaNumber = buildCode(normalizedNamespace, `NDA-${suffix}`);
          const expectedNda = {
            stakeholderId: stakeholder.id,
            ndaNumber,
            signedAt: demoDate("2025-01-15"),
            effectiveAt: demoDate("2025-02-01"),
            expiresAt,
            status: "recorded",
            ownerName: `${normalizedNamespace} Demo Legal Desk`,
            documentReference: `${normalizedNamespace}/documents/nda-${suffix}.demo`,
            notes: "Synthetic NDA metadata only; no document or real agreement exists.",
            isDemo: true,
          };
          const existingNda = await transaction.stakeholderNda.findUnique({
            where: { stakeholderId_ndaNumber: { stakeholderId: stakeholder.id, ndaNumber } },
          });
          const nda = existingNda
            ? existingNda
            : await transaction.stakeholderNda.create({ data: expectedNda });
          if (existingNda) {
            assertSame("NDA", existingNda, expectedNda);
          } else {
            result.ndasCreated += 1;
          }

          const approvalAction = "demo_metadata_recorded";
          const approvalDecision = index % 2 === 0 ? "recorded" : "pending";
          const existingApproval = await transaction.stakeholderNdaApproval.findFirst({
            where: { ndaId: nda.id, action: approvalAction },
          });
          if (existingApproval) {
            assertSame("NDA approval", existingApproval, {
              ndaId: nda.id,
              action: approvalAction,
              decision: approvalDecision,
              comment: "DEMO ONLY - no official approval decision.",
              isDemo: true,
            });
          } else {
            await transaction.stakeholderNdaApproval.create({
              data: {
                ndaId: nda.id,
                action: approvalAction,
                decision: approvalDecision,
                comment: "DEMO ONLY - no official approval decision.",
                decidedAt: approvalDecision === "recorded" ? demoDateTime("2025-01-16") : null,
                isDemo: true,
              },
            });
            result.approvalsCreated += 1;
          }
        }

        const assetAddress = `192.0.2.${ordinal}/32`;
        const domainName = ordinal % 2 === 0 ? `service-${suffix}.example.com` : null;
        const existingAsset = await transaction.stakeholderIpAsset.findUnique({
          where: { stakeholderId_ipCidr: { stakeholderId: stakeholder.id, ipCidr: assetAddress } },
        });
        const expectedAsset = {
          stakeholderId: stakeholder.id,
          ipCidr: assetAddress,
          domainName,
          label: `${normalizedNamespace} Synthetic service ${suffix}`,
          environment: index % 2 === 0 ? "DEMO" : "TEST",
          notes: "Documentation-only address and reserved example domain; never routed or operational.",
          isDemo: true,
        };
        const asset = existingAsset
          ? existingAsset
          : await transaction.stakeholderIpAsset.create({ data: expectedAsset });
        if (existingAsset) {
          assertSame("IP asset", existingAsset, expectedAsset);
        } else {
          result.ipAssetsCreated += 1;
        }

        const requestStatus = index % 4 === 0 ? "pending" : index % 4 === 1 ? "approved" : "expired";
        const expectedRequest = {
          ipAssetId: asset.id,
          status: requestStatus,
          purpose: "Synthetic whitelist review example only; no firewall configuration occurs.",
          requestedAt: demoDateTime("2026-01-10"),
          decidedAt: requestStatus === "pending" ? null : demoDateTime("2026-01-12"),
          validFrom: requestStatus === "approved" ? demoDateTime("2026-01-12") : null,
          validUntil: requestStatus === "approved" ? demoDateTime("2027-01-12") : requestStatus === "expired" ? demoDateTime("2026-03-01") : null,
          decisionNote: "DEMO ONLY - synthetic status; no external allowlist was changed.",
          isDemo: true,
        };
        const existingRequest = await transaction.stakeholderWhitelistRequest.findFirst({
          where: { ipAssetId: asset.id },
        });
        if (existingRequest) {
          assertSame("whitelist request", existingRequest, expectedRequest);
        } else {
          await transaction.stakeholderWhitelistRequest.create({ data: expectedRequest });
          result.whitelistRequestsCreated += 1;
        }

        if (index % 3 === 0) {
          const expectedCsirt = {
            stakeholderId: stakeholder.id,
            teamName: `${normalizedNamespace} Fictional Response Team ${suffix}`,
            status: index % 2 === 0 ? "verified_demo" : "unverified_demo",
            contactName: `${normalizedNamespace} Synthetic Contact`,
            contactEmail: `contact-${suffix}@example.org`,
            website: `https://csirt-${suffix}.example.net`,
            lastVerifiedAt: index % 2 === 0 ? demoDateTime("2026-01-20") : null,
            notes: "Fictional demonstration contact; not a real CSIRT or person.",
            isDemo: true,
          };
          const existingCsirt = await transaction.stakeholderCsirt.findUnique({
            where: { stakeholderId: stakeholder.id },
          });
          if (existingCsirt) {
            assertSame("CSIRT", existingCsirt, expectedCsirt);
          } else {
            await transaction.stakeholderCsirt.create({ data: expectedCsirt });
            result.csirtsCreated += 1;
          }
        }

        for (let activityIndex = 0; activityIndex < 2; activityIndex += 1) {
          const description = `${normalizedNamespace} DEMO activity ${activityIndex + 1} for ${code}`;
          const existingActivity = await transaction.stakeholderActivity.findFirst({
            where: { stakeholderId: stakeholder.id, description },
          });
          if (existingActivity) {
            assertSame("activity", existingActivity, {
              stakeholderId: stakeholder.id,
              category: "demo_record",
              actorLabel: `${normalizedNamespace} Demo Operator`,
              isDemo: true,
            });
            continue;
          }
          await transaction.stakeholderActivity.create({
            data: {
              stakeholderId: stakeholder.id,
              category: "demo_record",
              description,
              actorLabel: `${normalizedNamespace} Demo Operator`,
              details: { demo: true, namespace: normalizedNamespace } satisfies Prisma.InputJsonObject,
              isDemo: true,
              createdAt: demoDateTime(activityIndex === 0 ? "2026-01-11" : "2026-02-11"),
            },
          });
          result.activitiesCreated += 1;
        }
      }

      return result;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}
