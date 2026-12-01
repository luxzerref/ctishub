import { Prisma, type PrismaClient } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { activityStatuses } from "@/modules/activities/contract";
import {
  groupDashboardCtisLabels, groupDashboardImplementationYears,
  type DashboardCtisLabelCount, type DashboardImplementationYearCount,
} from "@/modules/dashboard/implementation-series";
import { stakeholderStatuses, unassignedSectorFilter } from "@/modules/stakeholders/contract";
import {
  groupDashboardYearClassifications, type DashboardYearCategoryStatusRow,
} from "@/modules/dashboard/year-composition";

export type DashboardFilters = {
  sectorId: string | null;
  sectorUnassigned: boolean;
  stakeholderId: string | null;
  stakeholderStatus: string | null;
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
  by_sector: Array<{ sector_id: string | null; sector_code: string; sector_name: string; count: number; badge_tone?: string | null }>;
  sector_options: Array<{ sector_id: string | null; sector_name: string }>;
  by_sector_status: Array<{
    sector_id: string | null;
    sector_code: string;
    sector_name: string;
    badge_tone?: string | null;
    status: string;
    count: number;
  }>;
  by_ctis_label: DashboardCtisLabelCount[];
  by_implementation_year: DashboardImplementationYearCount[];
  by_implementation_year_sector: DashboardYearCategoryStatusRow[];
  by_implementation_year_ctis_label: DashboardYearCategoryStatusRow[];
  data_updated_at: string | null;
  workflow_progress: DashboardWorkflowSummary[];
};

export type DashboardUpcomingActivity = {
  id: string;
  title: string;
  starts_at: string;
  ends_at: string | null;
  pic_name: string | null;
  status: string;
};

export type DashboardActivitySummary = {
  upcoming: DashboardUpcomingActivity[];
  data_updated_at: string | null;
};

export type DashboardVmSummary = {
  total: number;
  active_total: number;
  by_status: Array<{ status: string; count: number }>;
  by_environment: Array<{ environment: string | null; count: number; label?: string; badge_tone?: string | null }>;
  data_updated_at: string | null;
};

export type DashboardRecentActivitySummary = {
  id: string;
  stakeholder_name: string;
  description: string;
  category: string;
  created_at: string;
}[];

export type DashboardSummary = {
  generated_at: string;
  data_updated_at: string | null;
  stakeholder_metrics_available: boolean;
  stakeholders: DashboardStakeholderSummary | null;
  activities: DashboardActivitySummary | null;
  vm_inventory: DashboardVmSummary | null;
  recent_activity: DashboardRecentActivitySummary | null;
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

  const stakeholderStatus = params.get("stakeholder_status");
  if (stakeholderStatus !== null && !(stakeholderStatuses as readonly string[]).includes(stakeholderStatus)) {
    throw new DashboardQueryError("stakeholder_status");
  }

  return {
    sectorId: readOpaqueId("sector_id"),
    sectorUnassigned: params.get("sector_id") === unassignedSectorFilter,
    stakeholderId: readOpaqueId("stakeholder_id"),
    stakeholderStatus,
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
    ...(filters.sectorUnassigned
      ? { sectorId: null }
      : filters.sectorId
        ? { sectorId: filters.sectorId }
        : {}),
    ...(filters.stakeholderStatus ? { status: filters.stakeholderStatus } : {}),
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
  const [
    total, sectorGroups, statusGroups, sectorStatusGroups,
    labelStatusGroups, implementationDateStatusGroups, yearClassificationGroups,
    stakeholderAggregate, sectors, definitions, ctisLabelCatalog,
  ] = await client.$transaction([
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
    client.stakeholder.groupBy({
      by: ["sectorId", "status"],
      orderBy: [{ sectorId: "asc" }, { status: "asc" }],
      where,
      _count: { _all: true },
    }),
    client.stakeholder.groupBy({
      by: ["ctisLabelCode", "status"],
      orderBy: [{ ctisLabelCode: "asc" }, { status: "asc" }],
      where,
      _count: { _all: true },
    }),
    // An exact date and a year-only entry both belong to the same calendar
    // year. Grouped DB results avoid transferring individual stakeholders.
    client.stakeholder.groupBy({
      by: ["implementedAt", "status"],
      orderBy: [{ implementedAt: "asc" }, { status: "asc" }],
      where,
      _count: { _all: true },
    }),
    // One grouped read supplies the sector-IIV and CTIS-label composition
    // of every implementation year without exposing stakeholder records.
    client.stakeholder.groupBy({
      by: ["implementedAt", "sectorId", "ctisLabelCode", "status"],
      orderBy: [
        { implementedAt: "asc" }, { sectorId: "asc" },
        { ctisLabelCode: "asc" }, { status: "asc" },
      ],
      where,
      _count: { _all: true },
    }),
    client.stakeholder.aggregate({ where, _max: { updatedAt: true } }),
    client.sector.findMany({
      select: { id: true, code: true, name: true, badgeTone: true },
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
    client.referenceOption.findMany({ where: { category: "ctis_label" }, select: { code: true, label: true, badgeTone: true }, orderBy: { label: "asc" } }),
  ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });

  const sectorById = new Map(sectors.map((sector) => [sector.id, sector]));
  const sectorCounts = new Map(
    sectorGroups.map(({ sectorId, _count }) => [sectorId ?? unassignedSectorFilter, readAggregateCount(_count)]),
  );
  const selectedSectors = filters.sectorId && !filters.sectorUnassigned
    ? sectors.filter(({ id }) => id === filters.sectorId)
    : filters.sectorUnassigned
      ? []
      : sectors;
  const bySector = [
    ...selectedSectors.map((sector) => ({
      sector_id: sector.id,
      sector_code: sector.code,
      sector_name: sector.name,
      ...(sector.badgeTone ? { badge_tone: sector.badgeTone } : {}),
      count: sectorCounts.get(sector.id) ?? 0,
    })),
    ...(!filters.sectorId || filters.sectorUnassigned
      ? [{
          sector_id: null,
          sector_code: "UNASSIGNED",
          sector_name: "Belum ditetapkan",
          count: sectorCounts.get(unassignedSectorFilter) ?? 0,
        }]
      : []),
  ];
  const bySectorStatus = sectorStatusGroups.map(({ sectorId, status, _count }) => {
    const sector = sectorId ? sectorById.get(sectorId) : undefined;
    return {
      sector_id: sectorId,
      sector_code: sector?.code ?? "UNASSIGNED",
      sector_name: sector?.name ?? "Belum ditetapkan",
      ...(sector?.badgeTone ? { badge_tone: sector.badgeTone } : {}),
      status,
      count: readAggregateCount(_count),
    };
  });
  const byCtisLabel = groupDashboardCtisLabels(
    labelStatusGroups.map(({ ctisLabelCode, status, _count }) => ({
      ctisLabelCode, status, count: readAggregateCount(_count),
    })),
    ctisLabelCatalog.map(option => ({ code: option.code, name: option.label, badgeTone: option.badgeTone })),
  );
  const byImplementationYear = groupDashboardImplementationYears(
    implementationDateStatusGroups.map(({ implementedAt, status, _count }) => ({
      implementedAt, status, count: readAggregateCount(_count),
    })),
  );
  const yearClassifications = groupDashboardYearClassifications(
    yearClassificationGroups.map(({ implementedAt, sectorId, ctisLabelCode, status, _count }) => ({
      implementedAt, sectorId, ctisLabelCode, status, count: readAggregateCount(_count),
    })),
  );
  if (
    sumCounts(bySector) !== total ||
    sumCounts(statusGroups.map(({ _count }) => ({ count: readAggregateCount(_count) }))) !== total ||
    sumCounts(bySectorStatus) !== total ||
    sumCounts(byCtisLabel) !== total ||
    sumCounts(byImplementationYear) !== total ||
    sumCounts(yearClassifications.by_sector) !== total ||
    sumCounts(yearClassifications.by_ctis_label) !== total
  ) {
    throw new Error("Dashboard Stakeholder aggregates do not reconcile to the total.");
  }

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
    data_updated_at: stakeholderAggregate._max.updatedAt?.toISOString() ?? null,
    stakeholder_metrics_available: true,
    stakeholders: {
      total,
      by_status: statusGroups.map(({ status, _count }) => ({
        status,
        count: readAggregateCount(_count),
      })),
      by_sector: bySector.sort((left, right) => right.count - left.count || left.sector_name.localeCompare(right.sector_name)),
      sector_options: [
        ...sectors.map((sector) => ({ sector_id: sector.id, sector_name: sector.name })),
        { sector_id: null, sector_name: "Belum ditetapkan" },
      ],
      by_sector_status: bySectorStatus,
      by_ctis_label: byCtisLabel,
      by_implementation_year: byImplementationYear,
      by_implementation_year_sector: yearClassifications.by_sector,
      by_implementation_year_ctis_label: yearClassifications.by_ctis_label,
      data_updated_at: stakeholderAggregate._max.updatedAt?.toISOString() ?? null,
      workflow_progress: workflowProgress,
    },
    activities: null,
    vm_inventory: null,
    recent_activity: null,
    unavailable_metrics: [
      "NDA",
      "IP & whitelist",
      "CSIRT",
      "Agenda Kegiatan",
      "Total dan status inventaris VM",
      "Aktivitas terbaru",
      "Health infrastruktur",
    ],
  };
}

export async function getDashboardActivitySummary(
  client: PrismaClient = prisma,
  now = new Date(),
): Promise<DashboardActivitySummary> {
  const upcomingStatuses = activityStatuses.filter((status) => status === "SCHEDULED" || status === "ONGOING");
  const where = {
    archivedAt: null,
    startsAt: { gte: now },
    status: { in: upcomingStatuses },
  };
  const [records, aggregate] = await client.$transaction([
    client.ctisActivity.findMany({
      where,
      orderBy: [{ startsAt: "asc" }, { id: "asc" }],
      take: 5,
      select: {
        id: true,
        title: true,
        startsAt: true,
        endsAt: true,
        picName: true,
        status: true,
      },
    }),
    client.ctisActivity.aggregate({
      where: { archivedAt: null },
      _max: { updatedAt: true },
    }),
  ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });

  return {
    upcoming: records.map((record) => ({
      id: record.id,
      title: record.title,
      starts_at: record.startsAt.toISOString(),
      ends_at: record.endsAt?.toISOString() ?? null,
      pic_name: record.picName,
      status: record.status,
    })),
    data_updated_at: aggregate._max.updatedAt?.toISOString() ?? null,
  };
}

export async function getDashboardVmSummary(
  client: PrismaClient = prisma,
): Promise<DashboardVmSummary> {
  const where = { archivedAt: null };
  const [total, activeTotal, statusGroups, environmentGroups, aggregate, environments] = await client.$transaction([
    client.vmAsset.count({ where }),
    client.vmAsset.count({ where: { ...where, status: { in: ["active", "running"], mode: "insensitive" } } }),
    client.vmAsset.groupBy({
      by: ["status"],
      orderBy: { status: "asc" },
      where,
      _count: { _all: true },
    }),
    client.vmAsset.groupBy({
      by: ["environment"],
      orderBy: { environment: "asc" },
      where,
      _count: { _all: true },
    }),
    client.vmAsset.aggregate({ where, _max: { updatedAt: true } }),
    client.referenceOption.findMany({ where: { category: "vm_environment" }, select: { code: true, label: true, badgeTone: true } }),
  ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  const byStatus = statusGroups.map(({ status, _count }) => ({
    status,
    count: readAggregateCount(_count),
  }));
  const byEnvironment = environmentGroups.map(({ environment, _count }) => {
    const reference = environments.find(item => item.code === environment);
    return { environment, count: readAggregateCount(_count),
      label: reference?.label ?? (environment ? "Referensi tidak tersedia" : "Belum ditetapkan"),
      badge_tone: reference?.badgeTone ?? null,
    };
  });
  if (
    sumCounts(byStatus) !== total ||
    sumCounts(byEnvironment) !== total ||
    activeTotal !== sumCounts(byStatus.filter(({ status }) => ["active", "running"].includes(status.toLowerCase())))
  ) {
    throw new Error("Dashboard VM aggregates do not reconcile to the total.");
  }
  return {
    total,
    active_total: activeTotal,
    by_status: byStatus,
    by_environment: byEnvironment,
    data_updated_at: aggregate._max.updatedAt?.toISOString() ?? null,
  };
}

function sumCounts(counts: Array<{ count: number }>): number {
  return counts.reduce((total, item) => total + item.count, 0);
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
    data_updated_at: null,
    stakeholder_metrics_available: false,
    stakeholders: null,
    activities: null,
    vm_inventory: null,
    recent_activity: null,
    unavailable_metrics: [
      "Statistik Stakeholder memerlukan stakeholders:read",
      "Tahun implementasi",
      "NDA",
      "IP & whitelist",
      "CSIRT",
      "Agenda Kegiatan",
      "Total dan status inventaris VM",
      "Aktivitas terbaru",
      "Health infrastruktur",
    ],
  };
}
