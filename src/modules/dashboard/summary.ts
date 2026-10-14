import { Prisma, type PrismaClient } from "@prisma/client";

import { prisma } from "@/lib/prisma";

export type DashboardFilters = {
  sectorId: string | null;
  stakeholderId: string | null;
  stageId: string | null;
  workflowVersionId: string | null;
};

export type DashboardWorkflowSummary = {
  workflow_code: string;
  workflow_name: string;
  workflow_version_id: string;
  workflow_version: string;
  stages: Array<{ id: string; code: string; label: string; sort_order: number; stakeholder_count: number }>;
  unmapped_stakeholder_count: number;
};

export type DashboardStakeholderSummary = {
  total: number;
  by_status: Array<{ status: string; count: number }>;
  by_sector: Array<{ sector_id: string | null; sector_code: string; sector_name: string; count: number }>;
  workflow_progress: DashboardWorkflowSummary[];
};

export type DashboardActivitySummary = {
  id: string;
  stakeholder_name: string;
  description: string;
  category: string;
  created_at: string;
}[];

export type DashboardSummary = {
  generated_at: string;
  stakeholder_metrics_available: boolean;
  stakeholders: DashboardStakeholderSummary | null;
  recent_activity: DashboardActivitySummary | null;
  unavailable_metrics: string[];
};

export class DashboardQueryError extends Error {
  constructor(readonly field: string) {
    super(`Invalid query parameter: ${field}`);
  }
}

export function parseDashboardFilters(params: URLSearchParams): DashboardFilters {
  const readOpaqueId = (name: string) => {
    const value = params.get(name);
    if (value !== null && !/^[A-Za-z0-9_-]{1,64}$/.test(value)) {
      throw new DashboardQueryError(name);
    }
    return value;
  };

  if (params.has("implementation_year")) {
    throw new DashboardQueryError("implementation_year");
  }

  return {
    sectorId: readOpaqueId("sector_id"),
    stakeholderId: readOpaqueId("stakeholder_id"),
    stageId: readOpaqueId("stage_id"),
    workflowVersionId: readOpaqueId("workflow_version_id"),
  };
}

function buildStakeholderWhere(filters: DashboardFilters): Prisma.StakeholderWhereInput {
  const workflowInstanceFilter =
    filters.stageId || filters.workflowVersionId
      ? {
          workflowInstances: {
            some: {
              status: "active",
              ...(filters.stageId ? { currentStageId: filters.stageId } : {}),
              ...(filters.workflowVersionId ? { workflowVersionId: filters.workflowVersionId } : {}),
            },
          },
        }
      : {};

  return {
    archivedAt: null,
    status: { not: "archived" },
    ...(filters.sectorId ? { sectorId: filters.sectorId } : {}),
    ...(filters.stakeholderId ? { id: filters.stakeholderId } : {}),
    ...workflowInstanceFilter,
  };
}

function readAggregateCount(value: unknown): number {
  if (
    typeof value === "object" &&
    value !== null &&
    "_all" in value &&
    typeof value._all === "number" &&
    Number.isSafeInteger(value._all)
  ) {
    return value._all;
  }
  throw new Error("Prisma returned an unexpected Stakeholder aggregate result.");
}

export async function getDashboardSummary(
  filters: DashboardFilters,
  client: PrismaClient = prisma,
): Promise<DashboardSummary> {
  const where = buildStakeholderWhere(filters);
  const [total, sectorGroups, statusGroups, sectors, definitions] = await client.$transaction([
    client.stakeholder.count({ where }),
    client.stakeholder.groupBy({
      by: ["sectorId"],
      orderBy: { sectorId: "asc" },
      where,
      _count: { _all: true },
    }),
    client.stakeholder.groupBy({
      by: ["status"],
      orderBy: { status: "asc" },
      where,
      _count: { _all: true },
    }),
    client.sector.findMany({
      select: { id: true, code: true, name: true },
    }),
    client.workflowDefinition.findMany({
      where: { isActive: true },
      orderBy: { code: "asc" },
      select: {
        code: true,
        name: true,
        versions: {
          where: {
            isPublished: true,
            ...(filters.workflowVersionId ? { id: filters.workflowVersionId } : {}),
          },
          orderBy: { updatedAt: "desc" },
          take: 1,
          select: {
            id: true,
            version: true,
            stages: {
              orderBy: { sortOrder: "asc" },
              select: { id: true, code: true, name: true, sortOrder: true },
            },
            workflowInstances: {
              where: {
                status: "active",
                ...(filters.stageId ? { currentStageId: filters.stageId } : {}),
                stakeholder: where,
              },
              orderBy: [{ stakeholderId: "asc" }, { updatedAt: "desc" }],
              select: { stakeholderId: true, currentStageId: true },
            },
          },
        },
      },
    }),
  ]);

  const sectorById = new Map(sectors.map((sector) => [sector.id, sector]));
  const bySector = sectorGroups.map(({ sectorId, _count }) => {
    const sector = sectorId ? sectorById.get(sectorId) : undefined;
    return {
      sector_id: sectorId,
      sector_code: sector?.code ?? "UNASSIGNED",
      sector_name: sector?.name ?? "Belum ditetapkan",
      count: readAggregateCount(_count),
    };
  });

  const workflowProgress: DashboardWorkflowSummary[] = [];
  for (const definition of definitions) {
    const version = definition.versions[0];
    if (!version) {
      continue;
    }

    const stageIds = new Set(version.stages.map(({ id }) => id));
    const latestInstanceByStakeholder = new Map<string, string | null>();
    for (const instance of version.workflowInstances) {
      if (!latestInstanceByStakeholder.has(instance.stakeholderId)) {
        latestInstanceByStakeholder.set(instance.stakeholderId, instance.currentStageId);
      }
    }

    workflowProgress.push({
      workflow_code: definition.code,
      workflow_name: definition.name,
      workflow_version_id: version.id,
      workflow_version: version.version,
      stages: version.stages.map((stage) => ({
        id: stage.id,
        code: stage.code,
        label: stage.name,
        sort_order: stage.sortOrder,
        stakeholder_count: [...latestInstanceByStakeholder.values()].filter((stageId) => stageId === stage.id).length,
      })),
      unmapped_stakeholder_count: Math.max(
        0,
        total -
          [...latestInstanceByStakeholder.values()].filter(
            (stageId) => stageId !== null && stageIds.has(stageId),
          ).length,
      ),
    });
  }

  return {
    generated_at: new Date().toISOString(),
    stakeholder_metrics_available: true,
    stakeholders: {
      total,
      by_status: statusGroups.map(({ status, _count }) => ({
        status,
        count: readAggregateCount(_count),
      })),
      by_sector: bySector.sort((left, right) => right.count - left.count || left.sector_name.localeCompare(right.sector_name)),
      workflow_progress: workflowProgress,
    },
    recent_activity: null,
    unavailable_metrics: [
      "Tahun implementasi",
      "NDA",
      "IP & whitelist",
      "CSIRT",
      "Kegiatan",
      "Total dan status inventaris VM",
      "Aktivitas terbaru",
      "Health infrastruktur",
    ],
  };
}

export async function getRecentStakeholderActivity(
  client: PrismaClient = prisma,
): Promise<NonNullable<DashboardSummary["recent_activity"]>> {
  const records = await client.stakeholderActivity.findMany({
    where: { stakeholder: { archivedAt: null } },
    orderBy: { createdAt: "desc" },
    take: 8,
    select: {
      id: true,
      category: true,
      description: true,
      createdAt: true,
      stakeholder: { select: { name: true } },
    },
  });
  return records.map((record) => ({
    id: record.id,
    stakeholder_name: record.stakeholder.name,
    description: record.description,
    category: record.category,
    created_at: record.createdAt.toISOString(),
  }));
}

export function stakeholderMetricsUnavailable(): DashboardSummary {
  return {
    generated_at: new Date().toISOString(),
    stakeholder_metrics_available: false,
    stakeholders: null,
    recent_activity: null,
    unavailable_metrics: [
      "Statistik Stakeholder memerlukan stakeholders:read",
      "Tahun implementasi",
      "NDA",
      "IP & whitelist",
      "CSIRT",
      "Kegiatan",
      "Total dan status inventaris VM",
      "Aktivitas terbaru",
      "Health infrastruktur",
    ],
  };
}
