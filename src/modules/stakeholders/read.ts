import { Prisma, type Stakeholder } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { stakeholderStatuses, unassignedSectorFilter } from "@/modules/stakeholders/contract";
import { jakartaToday, ndaValidityFilters, resolveNdaValidity, type NdaValidityFilter, type NdaValidityStatus, type NdaValidityType } from "@/modules/stakeholders/nda-reminders";
import { resolveWhitelistStatus, type WhitelistStatus } from "@/modules/stakeholders/whitelist-status";
import type { StakeholderDatePrecision } from "@/modules/stakeholders/year";

import { primaryNdaValidityCounts, normalizeNdaStage, normalizeNdaSelection, type NdaAgreementStage, type NdaSelectionStatus } from "@/modules/stakeholders/nda-selection";

export const stakeholderSortFields = ["name", "code", "status", "created_at", "updated_at", "implemented_at"] as const;
export const stakeholderStatusFilters = stakeholderStatuses;

export const ndaStatusFilters = ["active", "expired", "missing", "pending"] as const;

export type StakeholderSortField = (typeof stakeholderSortFields)[number];
export type StakeholderStatusFilter = (typeof stakeholderStatusFilters)[number];
export type NdaStatusFilter = (typeof ndaStatusFilters)[number];
export type SortOrder = "asc" | "desc";

export type StakeholderListQuery = {
  page: number;
  pageSize: number;
  search: string;
  sectorId: string | null;
  stakeholderType: string | null;
  ownershipType: string | null;
  industrySubsector: string | null;
  stakeholderStatus: StakeholderStatusFilter | null;
  implementationStageId: string | null;
  ndaStatus: NdaStatusFilter | null;
  ndaValidity?: NdaValidityFilter;
  includeArchived: boolean;
  sort: StakeholderSortField;
  order: SortOrder;
};

export type StakeholderReadRecord = Pick<
  Stakeholder,
  | "id"
  | "code"
  | "name"
  | "legalName"
  | "stakeholderType"
  | "sectorId"
  | "parentStakeholderId"
  | "status"
  | "createdAt"
  | "updatedAt"
> & {
  sector: { id: string; code: string; name: string; badgeTone?: string | null } | null;
  ownershipOption?: { id: string; code: string; label: string; badgeTone?: string | null } | null;
  subsectorOption?: { id: string; code: string; label: string; badgeTone?: string | null } | null;
  parentStakeholder?: { id: string; code: string; name: string } | null;
  logo?: { updatedAt: Date } | null;
  sectorSupervisorCode?: string | null;
  ctisLabelCode?: string | null;
};

export type StakeholderReadDto = {
  id: string;
  stakeholder_code: string;
  name: string;
  legal_name: string | null;
  sector_id: string | null;
  sector: { id: string; code: string; name: string; badgeTone?: string | null } | null;
  pembina_sektor?: string | null;
  labeling_ctis?: string | null;
  logo_url?: string | null;
  stakeholder_type: string | null;
  ownership_type: string | null;
  ownership_label: string | null;
  ownership_badge_tone?: string | null;
  industry_subsector: string | null;
  industry_subsector_label: string | null;
  subsector_badge_tone?: string | null;
  parent_stakeholder_id: string | null;
  parent_stakeholder: { id: string; code: string; name: string } | null;
  status: string;
  created_at: string;
  updated_at: string;
};

export type StakeholderListRowDto = StakeholderReadDto & {
  pic_name: string | null;
  submitted_at: string | null;
  implemented_at: string | null;
  implementation_stage: { id: string; code: string; label: string } | null;
  nda_status: "active" | "expired" | "missing" | "pending" | null;
  nda_access_restricted: boolean;
  nda_validity_counts?: Partial<Record<NdaValidityFilter, number>> | null;
  whitelist_asset_count: number | null;
  ip_access_restricted: boolean;
};

export type StakeholderListResult = {
  data: StakeholderListRowDto[];
  meta: { page: number; page_size: number; total: number };
  summary: {
    total: number;
    status_counts: Record<StakeholderStatusFilter, number>;
    nda_reminders?: { expiring_30_days: number; expired: number } | null;
    sectors: Array<{ sector_id: string | null; sector_code: string; sector_name: string; count: number; badge_tone?: string | null }>;
  };
  filters: {
    sectors: Array<{ id: string; code: string; name: string; badgeTone?: string | null }>;
    workflow_stages: Array<{ id: string; code: string; label: string; workflow_name: string; version: string }>;
  };
  access: { nda: boolean; ip: boolean };
};

export type StakeholderProgressDto = {
  workflow_instances: Array<{
    id: string;
    status: string;
    workflow_code: string;
    workflow_name: string;
    workflow_version: string;
    is_demo: boolean;
    current_stage: { id: string; code: string; label: string; sort_order: number } | null;
    events: Array<{ id: string; action: string; stage_label: string; created_at: string }>;
  }>;
  milestones: Array<{
    id: string;
    title: string;
    description: string | null;
    status: string;
    due_at: string | null;
    completed_at: string | null;
    is_demo: boolean;
  }>;
};

export type StakeholderNdaDto = {
  id: string;
  updated_at?: string;
  nda_number: string;
  bssn_number: string | null;
  stakeholder_number: string | null;
  bssn_signer_name: string | null;
  bssn_signer_title: string | null;
  stakeholder_signer_name: string | null;
  stakeholder_signer_title: string | null;
  document_id: string | null;
  validity_type: NdaValidityType;
  agreement_stage?: NdaAgreementStage;
  selection_status?: NdaSelectionStatus;
  validity_status: NdaValidityStatus;
  validity_days: number | null;
  signed_at: string | null;
  effective_at: string | null;
  expires_at: string | null;
  status: "active" | "expired" | "pending";
  owner_name: string | null;
  document_reference: string | null;
  classification: string | null;
  notes: string | null;
  is_demo: boolean;
  approvals: Array<{ id: string; action: string; decision: string; comment: string | null; created_at: string }>;
};

export type StakeholderIpAssetDto = {
  id: string;
  ip_cidr: string | null;
  domain_name: string | null;
  label: string;
  environment: string | null;
  classification: string | null;
  notes: string | null;
  verified_at: string | null;
  is_demo: boolean;
  whitelist_status: WhitelistStatus;
  valid_until: string | null;
};

export type StakeholderOverviewDto = StakeholderReadDto & {
  description: string | null;
  pic_name: string | null;
  submitted_at: string | null;
  implemented_at: string | null;
  submitted_at_precision?: StakeholderDatePrecision;
  implemented_at_precision?: StakeholderDatePrecision;
  archived_at: string | null;
  is_demo: boolean;
  csirt: {
    team_name: string;
    status: string;
    contact_name: string | null;
    contact_email: string | null;
    website: string | null;
    last_verified_at: string | null;
    notes: string | null;
    is_demo: boolean;
  } | null;
  access: { csirt: boolean };
};

export type StakeholderActivityDto = {
  id: string;
  category: string;
  description: string;
  actor_label: string | null;
  created_at: string;
  is_demo: boolean;
};

export class StakeholderQueryError extends Error {
  constructor(readonly field: string) {
    super(`Invalid query parameter: ${field}`);
  }
}

function readInteger(params: URLSearchParams, name: string, fallback: number, maximum: number): number {
  const value = params.get(name);
  if (value === null) return fallback;
  if (!/^\d+$/.test(value)) throw new StakeholderQueryError(name);
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) throw new StakeholderQueryError(name);
  return parsed;
}

function readOpaqueId(params: URLSearchParams, name: string): string | null {
  const value = params.get(name);
  if (value !== null && !/^[A-Za-z0-9_-]{1,64}$/.test(value)) {
    throw new StakeholderQueryError(name);
  }
  return value;
}

function readEnum<T extends readonly string[]>(
  params: URLSearchParams,
  name: string,
  allowed: T,
): T[number] | null {
  const value = params.get(name);
  if (value === null) return null;
  if (!allowed.includes(value)) throw new StakeholderQueryError(name);
  return value;
}

export function parseStakeholderListQuery(params: URLSearchParams): StakeholderListQuery {
  const supportedParameters = new Set([
    "page",
    "page_size",
    "search",
    "sector_id",
    "stakeholder_type",
    "ownership_type",
    "industry_subsector",
    "stakeholder_status",
    "implementation_stage_id",
    "nda_status",
    "nda_validity",
    "include_archived",
    "sort",
    "order",
  ]);
  for (const key of params.keys()) {
    if (!supportedParameters.has(key)) throw new StakeholderQueryError(key);
  }

  const search = params.get("search") ?? "";
  if (search.length > 160) throw new StakeholderQueryError("search");

  const sort = params.get("sort") ?? "name";
  if (!(stakeholderSortFields as readonly string[]).includes(sort)) throw new StakeholderQueryError("sort");
  const order = params.get("order") ?? "asc";
  if (order !== "asc" && order !== "desc") throw new StakeholderQueryError("order");
  const includeArchivedValue = params.get("include_archived") ?? "false";
  if (includeArchivedValue !== "true" && includeArchivedValue !== "false") {
    throw new StakeholderQueryError("include_archived");
  }

  const ndaValidity = readEnum(params, "nda_validity", ndaValidityFilters);
  return {
    ...(ndaValidity ? { ndaValidity } : {}),
    page: readInteger(params, "page", 1, 1_000_000),
    pageSize: readInteger(params, "page_size", 20, 100),
    search,
    sectorId: readOpaqueId(params, "sector_id"),
    stakeholderType: readOpaqueId(params, "stakeholder_type"),
    ownershipType: readOpaqueId(params, "ownership_type"),
    industrySubsector: readOpaqueId(params, "industry_subsector"),
    stakeholderStatus: readEnum(params, "stakeholder_status", stakeholderStatusFilters),
    implementationStageId: readOpaqueId(params, "implementation_stage_id"),
    ndaStatus: readEnum(params, "nda_status", ndaStatusFilters),
    includeArchived: includeArchivedValue === "true",
    sort: sort as StakeholderSortField,
    order,
  };
}

export function toStakeholderReadDto(record: StakeholderReadRecord): StakeholderReadDto {
  return {
    id: record.id,
    stakeholder_code: record.code,
    name: record.name,
    legal_name: record.legalName,
    sector_id: record.sectorId,
    sector: record.sector,
    pembina_sektor: record.sectorSupervisorCode ?? null,
    labeling_ctis: record.ctisLabelCode ?? null,
    logo_url: record.logo ? `/api/v1/stakeholders/${encodeURIComponent(record.id)}/logo?v=${record.logo.updatedAt.getTime()}` : null,
    stakeholder_type: record.stakeholderType,
    ownership_type: record.ownershipOption?.code ?? null,
    ownership_label: record.ownershipOption?.label ?? null,
    ...(record.ownershipOption?.badgeTone ? { ownership_badge_tone: record.ownershipOption.badgeTone } : {}),
    industry_subsector: record.subsectorOption?.code ?? null,
    industry_subsector_label: record.subsectorOption?.label ?? null,
    ...(record.subsectorOption?.badgeTone ? { subsector_badge_tone: record.subsectorOption.badgeTone } : {}),
    parent_stakeholder_id: record.parentStakeholderId ?? null,
    parent_stakeholder: record.parentStakeholder ?? null,
    status: record.status,
    created_at: record.createdAt.toISOString(),
    updated_at: record.updatedAt.toISOString(),
  };
}

function currentNdaWhere(now: Date): Prisma.StakeholderNdaWhereInput {
  return {
    AND: [
      { OR: [{ effectiveAt: null }, { effectiveAt: { lte: now } }] },
      { OR: [{ expiresAt: null }, { expiresAt: { gte: now } }] },
    ],
  };
}

export function ndaValidityWhere(status: NdaValidityStatus, today: Date): Prisma.StakeholderNdaWhereInput {
  const effective = { OR: [{ effectiveAt: null }, { effectiveAt: { lte: today } }] };
  const horizon = new Date(today.getTime() + 30 * 86_400_000);
  switch (status) {
    case "pending": return { effectiveAt: { gt: today } };
    case "expired": return { AND: [effective, { expiresAt: { lt: today } }] };
    case "today": return { AND: [effective, { expiresAt: today }] };
    case "expiring": return { AND: [effective, { expiresAt: { gt: today, lte: horizon } }] };
    case "active": return { AND: [effective, { expiresAt: { gt: horizon } }] };
    case "indefinite": return { AND: [effective, { expiresAt: null, validityType: "indefinite" }] };
    case "unknown": return { AND: [effective, { expiresAt: null, validityType: { not: "indefinite" } }] };
  }
}

function buildWhere(
  query: StakeholderListQuery,
  now: Date,
  access: { ip: boolean },
): Prisma.StakeholderWhereInput {
  const where: Prisma.StakeholderWhereInput = {
    archivedAt: query.includeArchived ? { not: null } : null,
    ...(query.sectorId
      ? { sectorId: query.sectorId === unassignedSectorFilter ? null : query.sectorId }
      : {}),
    ...(query.stakeholderType ? { stakeholderType: query.stakeholderType === "__unassigned__" ? null : query.stakeholderType } : {}),
    ...(query.ownershipType ? {
      ownershipOption: query.ownershipType === "__unassigned__"
        ? null : { is: { category: "ownership_type", code: query.ownershipType } },
    } : {}),
    ...(query.industrySubsector ? {
      subsectorOption: query.industrySubsector === "__unassigned__"
        ? null : { is: { category: "industry_subsector", code: query.industrySubsector } },
    } : {}),
    ...(query.stakeholderStatus ? { status: query.stakeholderStatus } : {}),
    ...(query.implementationStageId
      ? { workflowInstances: { some: { status: "active", currentStageId: query.implementationStageId } } }
      : {}),
    ...(query.search
      ? {
          OR: [
            { name: { contains: query.search, mode: "insensitive" } },
            { code: { contains: query.search, mode: "insensitive" } },
            { legalName: { contains: query.search, mode: "insensitive" } },
            { website: { contains: query.search, mode: "insensitive" } },
            { picName: { contains: query.search, mode: "insensitive" } },
            ...(access.ip
              ? [{ ipAssets: { some: { domainName: { contains: query.search, mode: "insensitive" as const } } } }]
              : []),
          ],
        }
      : {}),
  };

  if (query.ndaStatus === "missing") {
    where.ndas = { none: {} };
  } else if (query.ndaStatus === "active") {
    where.ndas = { some: currentNdaWhere(now) };
  } else if (query.ndaStatus === "expired") {
    where.ndas = {
      some: { expiresAt: { lt: now } },
      none: currentNdaWhere(now),
    };
  } else if (query.ndaStatus === "pending") {
    where.ndas = { some: { effectiveAt: { gt: now } } };
  }
  if (query.ndaValidity) {
    const validity: Prisma.StakeholderWhereInput = { ndas: query.ndaValidity === "missing" ? { none: {} } : query.ndaValidity === "not_selected" ? { some: {}, none: { selectionStatus: "primary" } } : { some: { selectionStatus: "primary", ...ndaValidityWhere(query.ndaValidity, now) } } };
    // Preserve a legacy NDA status filter if a caller supplies both filters.
    return { AND: [where, validity] };
  }
  return where;
}

export function buildOrderBy(query: Pick<StakeholderListQuery, "sort" | "order">): Prisma.StakeholderOrderByWithRelationInput[] {
  if (query.sort === "implemented_at") {
    return [{ implementedAt: { sort: query.order, nulls: "last" } }, { name: "asc" }, { id: "asc" }];
  }
  const prismaField = query.sort === "created_at" ? "createdAt" : query.sort === "updated_at" ? "updatedAt" : query.sort;
  return query.sort === "status"
    ? [{ status: query.order }, { name: "asc" }, { id: "asc" }]
    : [{ [prismaField]: query.order }, { id: "asc" }];
}

function calculateNdaStatus(
  ndas: Array<{ effectiveAt: Date | null; expiresAt: Date | null }>,
  now: Date,
): "active" | "expired" | "missing" | "pending" {
  if (!ndas.length) return "missing";
  if (ndas.some(({ effectiveAt, expiresAt }) => (!effectiveAt || effectiveAt <= now) && (!expiresAt || expiresAt >= now))) {
    return "active";
  }
  if (ndas.some(({ effectiveAt }) => effectiveAt && effectiveAt > now)) return "pending";
  return "expired";
}

export async function listStakeholders(
  query: StakeholderListQuery,
  access: { nda: boolean; ip: boolean },
): Promise<StakeholderListResult> {
  const now = new Date();
  const today = new Date(jakartaToday(now) + "T00:00:00Z");
  const where = buildWhere(query, today, access);
  const statusSummaryWhere = buildWhere({ ...query, stakeholderStatus: null }, today, access);
  const skip = (query.page - 1) * query.pageSize;
  const [records, total, statusGroups, sectorGroups, sectors, workflowDefinitions] = await prisma.$transaction([
    prisma.stakeholder.findMany({
      where,
      select: {
        id: true,
        code: true,
        name: true,
        legalName: true,
        stakeholderType: true,
        sectorId: true,
        sectorSupervisorCode: true, ctisLabelCode: true,
        parentStakeholderId: true,
        ownershipOption: { select: { id: true, code: true, label: true, badgeTone: true } },
        subsectorOption: { select: { id: true, code: true, label: true, badgeTone: true } },
        parentStakeholder: { select: { id: true, code: true, name: true } },
        status: true,
        createdAt: true,
        updatedAt: true,
        picName: true,
        submittedAt: true,
        implementedAt: true,
        sector: { select: { id: true, code: true, name: true, badgeTone: true } },
        logo: { select: { updatedAt: true } },
        workflowInstances: {
          where: { status: "active" },
          orderBy: { updatedAt: "desc" },
          take: 1,
          select: { currentStage: { select: { id: true, code: true, name: true } } },
        },
        ...(access.nda ? { ndas: { select: { effectiveAt: true, expiresAt: true, validityType: true, selectionStatus: true } } } : {}),
        ...(access.ip ? { ipAssets: { select: { id: true } } } : {}),
      },
      orderBy: buildOrderBy(query),
      skip,
      take: query.pageSize,
    }),
    prisma.stakeholder.count({ where }),
    prisma.stakeholder.groupBy({
      by: ["status"],
      where: statusSummaryWhere,
      orderBy: { status: "asc" },
      _count: { _all: true },
    }),
    prisma.stakeholder.groupBy({
      by: ["sectorId"],
      where,
      orderBy: { sectorId: "asc" },
      _count: { _all: true },
    }),
    prisma.sector.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, code: true, name: true, badgeTone: true },
    }),
    prisma.workflowDefinition.findMany({
      where: { isActive: true },
      orderBy: { code: "asc" },
      select: {
        name: true,
        versions: {
          where: { isPublished: true },
          orderBy: { updatedAt: "desc" },
          take: 1,
          select: { version: true, stages: { orderBy: { sortOrder: "asc" }, select: { id: true, code: true, name: true } } },
        },
      },
    }),
  ]);

  // Formal NDA reminders are not inferred from linked PDF files.
  // Date-only values must be compared by WIB calendar date, not UTC time-of-day.
  const [expiringSoon, expiredNdas] = access.nda ? await Promise.all([
    prisma.stakeholderNda.count({
      where: { stakeholder: { archivedAt: null }, selectionStatus: "primary", OR: [ndaValidityWhere("today", today), ndaValidityWhere("expiring", today)] },
    }),
    prisma.stakeholderNda.count({
      where: { stakeholder: { archivedAt: null }, selectionStatus: "primary", ...ndaValidityWhere("expired", today) },
    }),
  ]) : [0, 0];
  const sectorById = new Map(sectors.map((sector) => [sector.id, sector]));
  const statusCounts = Object.fromEntries(
    stakeholderStatusFilters.map((status) => {
      const count = statusGroups.find((group) => group.status === status)?._count;
      return [status, count && typeof count === "object" && "_all" in count ? count._all ?? 0 : 0];
    }),
  ) as Record<StakeholderStatusFilter, number>;
  const stageOptions = workflowDefinitions.flatMap((definition) =>
    definition.versions.flatMap((version) =>
      version.stages.map((stage) => ({
        id: stage.id,
        code: stage.code,
        label: stage.name,
        workflow_name: definition.name,
        version: version.version,
      })),
    ),
  );

  return {
    data: records.map((record) => {
      const base = toStakeholderReadDto(record);
      const currentStage = record.workflowInstances[0]?.currentStage ?? null;
      return {
        ...base,
        pic_name: record.picName,
        submitted_at: record.submittedAt?.toISOString() ?? null,
        implemented_at: record.implementedAt?.toISOString() ?? null,
        implementation_stage: currentStage
          ? { id: currentStage.id, code: currentStage.code, label: currentStage.name }
          : null,
        nda_status: access.nda ? calculateNdaStatus(record.ndas, today) : null,
        nda_validity_counts: access.nda ? primaryNdaValidityCounts(record.ndas, now) : null,
        nda_access_restricted: !access.nda,
        whitelist_asset_count: access.ip ? record.ipAssets.length : null,
        ip_access_restricted: !access.ip,
      };
    }),
    meta: { page: query.page, page_size: query.pageSize, total },
    summary: {
      total,
      status_counts: statusCounts,
      nda_reminders: access.nda ? { expiring_30_days: expiringSoon, expired: expiredNdas } : null,
      sectors: sectorGroups.map(({ sectorId, _count }) => {
        const sector = sectorId ? sectorById.get(sectorId) : undefined;
        return {
          sector_id: sectorId,
          sector_code: sector?.code ?? "UNASSIGNED",
          sector_name: sector?.name ?? "Belum ditetapkan",
          ...(sector?.badgeTone ? { badge_tone: sector.badgeTone } : {}),
          count: _count && typeof _count === "object" && "_all" in _count ? _count._all ?? 0 : 0,
        };
      }).sort((left, right) => right.count - left.count || left.sector_name.localeCompare(right.sector_name)),
    },
    filters: {
      sectors,
      workflow_stages: stageOptions,
    },
    access,
  };
}

export async function getStakeholderById(id: string): Promise<StakeholderReadDto | null> {
  const record = await prisma.stakeholder.findFirst({
    where: { id, archivedAt: null },
    select: {
      id: true,
      code: true,
      name: true,
      legalName: true,
      stakeholderType: true,
      sectorId: true,
      sectorSupervisorCode: true, ctisLabelCode: true,
      parentStakeholderId: true,
      ownershipOption: { select: { id: true, code: true, label: true, badgeTone: true } },
      subsectorOption: { select: { id: true, code: true, label: true, badgeTone: true } },
      parentStakeholder: { select: { id: true, code: true, name: true } },
      status: true,
      createdAt: true,
      updatedAt: true,
      sector: { select: { id: true, code: true, name: true, badgeTone: true } },
      logo: { select: { updatedAt: true } },
    },
  });
  return record ? toStakeholderReadDto(record) : null;
}

export async function getStakeholderOverview(id: string, access: { csirt: boolean }): Promise<StakeholderOverviewDto | null> {
  const record = await prisma.stakeholder.findFirst({
    where: { id },
    select: {
      id: true,
      code: true,
      name: true,
      legalName: true,
      stakeholderType: true,
      sectorId: true,
      sectorSupervisorCode: true, ctisLabelCode: true,
      parentStakeholderId: true,
      ownershipOption: { select: { id: true, code: true, label: true, badgeTone: true } },
      subsectorOption: { select: { id: true, code: true, label: true, badgeTone: true } },
      parentStakeholder: { select: { id: true, code: true, name: true } },
      status: true,
      createdAt: true,
      updatedAt: true,
      picName: true,
      submittedAt: true,
      implementedAt: true,
      submittedAtPrecision: true,
      implementedAtPrecision: true,
      archivedAt: true,
      notes: true,
      isDemo: true,
      sector: { select: { id: true, code: true, name: true, badgeTone: true } },
      logo: { select: { updatedAt: true } },
      ...(access.csirt ? {
        csirt: {
          select: {
            teamName: true,
            status: true,
            contactName: true,
            contactEmail: true,
            website: true,
            lastVerifiedAt: true,
            notes: true,
            isDemo: true,
          },
        },
      } : {}),
    },
  });
  if (!record) return null;

  return {
    ...toStakeholderReadDto(record),
    description: record.notes,
    pic_name: record.picName,
    submitted_at: record.submittedAt?.toISOString() ?? null,
    implemented_at: record.implementedAt?.toISOString() ?? null,
    submitted_at_precision: record.submittedAtPrecision as StakeholderDatePrecision,
    implemented_at_precision: record.implementedAtPrecision as StakeholderDatePrecision,
    archived_at: record.archivedAt?.toISOString() ?? null,
    is_demo: record.isDemo,
    csirt: access.csirt && record.csirt ? {
      team_name: record.csirt.teamName,
      status: record.csirt.status,
      contact_name: record.csirt.contactName,
      contact_email: record.csirt.contactEmail,
      website: record.csirt.website,
      last_verified_at: record.csirt.lastVerifiedAt?.toISOString() ?? null,
      notes: record.csirt.notes,
      is_demo: record.csirt.isDemo,
    } : null,
    access,
  };
}

export async function getStakeholderProgress(id: string): Promise<StakeholderProgressDto | null> {
  const stakeholder = await prisma.stakeholder.findFirst({
    where: { id },
    select: { id: true },
  });
  if (!stakeholder) return null;

  const instances = await prisma.stakeholderWorkflowInstance.findMany({
    where: { stakeholderId: id },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      status: true,
      workflowVersion: {
        select: {
          version: true,
          name: true,
          description: true,
          workflowDefinition: { select: { code: true, name: true } },
        },
      },
      currentStage: { select: { id: true, code: true, name: true, sortOrder: true } },
      stageEvents: {
        orderBy: { createdAt: "desc" },
        take: 50,
        select: { id: true, action: true, createdAt: true, stage: { select: { name: true } } },
      },
    },
  });

  const milestones = await prisma.stakeholderMilestone.findMany({
    where: { stakeholderId: id },
    orderBy: [{ dueAt: "asc" }, { createdAt: "asc" }],
    select: { id: true, title: true, description: true, status: true, dueAt: true, completedAt: true, isDemo: true },
  });

  return {
    workflow_instances: instances.map((instance) => ({
      id: instance.id,
      status: instance.status,
      workflow_code: instance.workflowVersion.workflowDefinition.code,
      workflow_name: instance.workflowVersion.workflowDefinition.name,
      workflow_version: instance.workflowVersion.version,
      is_demo: instance.workflowVersion.workflowDefinition.code.startsWith("DEMO-") ||
        instance.workflowVersion.name?.includes("DEMO ONLY") === true ||
        instance.workflowVersion.description?.includes("Synthetic") === true,
      current_stage: instance.currentStage
        ? { id: instance.currentStage.id, code: instance.currentStage.code, label: instance.currentStage.name, sort_order: instance.currentStage.sortOrder }
        : null,
      events: instance.stageEvents.map((event) => ({
        id: event.id, action: event.action, stage_label: event.stage.name, created_at: event.createdAt.toISOString(),
      })),
    })),
    milestones: milestones.map((milestone) => ({
      id: milestone.id, title: milestone.title, description: milestone.description, status: milestone.status,
      due_at: milestone.dueAt?.toISOString() ?? null, completed_at: milestone.completedAt?.toISOString() ?? null,
      is_demo: milestone.isDemo,
    })),
  };
}

export async function getStakeholderNdas(id: string): Promise<StakeholderNdaDto[] | null> {
  const exists = await prisma.stakeholder.findFirst({ where: { id }, select: { id: true } });
  if (!exists) return null;
  const now = new Date();
  const ndas = await prisma.stakeholderNda.findMany({
    where: { stakeholderId: id },
    orderBy: [{ expiresAt: "desc" }, { createdAt: "desc" }],
    select: {
      id: true, ndaNumber: true, signedAt: true, effectiveAt: true, expiresAt: true, ownerName: true, updatedAt: true,
      bssnNumber: true, stakeholderNumber: true, bssnSignerName: true, bssnSignerTitle: true,
      stakeholderSignerName: true, stakeholderSignerTitle: true, validityType: true, documentId: true, agreementStage: true, selectionStatus: true,
      documentReference: true, classification: true, notes: true, isDemo: true,
      approvals: { orderBy: { createdAt: "desc" }, select: { id: true, action: true, decision: true, comment: true, createdAt: true } },
    },
  });
  const today = new Date(jakartaToday(now) + "T00:00:00Z");
  return ndas.map((nda): StakeholderNdaDto => {
    const validity = resolveNdaValidity(nda, now);
    return {
    id: nda.id, ...(nda.updatedAt ? { updated_at: nda.updatedAt.toISOString() } : {}), nda_number: nda.ndaNumber, signed_at: nda.signedAt?.toISOString() ?? null,
    bssn_number: nda.bssnNumber, stakeholder_number: nda.stakeholderNumber,
    bssn_signer_name: nda.bssnSignerName, bssn_signer_title: nda.bssnSignerTitle,
    stakeholder_signer_name: nda.stakeholderSignerName, stakeholder_signer_title: nda.stakeholderSignerTitle,
    document_id: nda.documentId, validity_type: validity.type, validity_status: validity.status, validity_days: validity.days,
    agreement_stage: normalizeNdaStage(nda.agreementStage), selection_status: normalizeNdaSelection(nda.selectionStatus),
    effective_at: nda.effectiveAt?.toISOString() ?? null, expires_at: nda.expiresAt?.toISOString() ?? null,
    status: nda.effectiveAt && nda.effectiveAt > today ? "pending" : nda.expiresAt && nda.expiresAt < today ? "expired" : "active",
    owner_name: nda.ownerName, document_reference: nda.documentReference, classification: nda.classification,
    notes: nda.notes, is_demo: nda.isDemo,
    approvals: nda.approvals.map((approval) => ({
      id: approval.id, action: approval.action, decision: approval.decision, comment: approval.comment,
      created_at: approval.createdAt.toISOString(),
    })),
    };
  });
}

export async function getStakeholderIpAssets(id: string): Promise<StakeholderIpAssetDto[] | null> {
  const exists = await prisma.stakeholder.findFirst({ where: { id }, select: { id: true } });
  if (!exists) return null;
  const now = new Date();
  const assets = await prisma.stakeholderIpAsset.findMany({
    where: { stakeholderId: id },
    orderBy: { createdAt: "desc" },
    select: {
      id: true, ipCidr: true, domainName: true, label: true, environment: true, verifiedAt: true,
      classification: true, notes: true, isDemo: true,
      requests: { orderBy: { createdAt: "desc" }, take: 1, select: { status: true, validUntil: true } },
    },
  });
  return assets.map((asset) => {
    const latest = asset.requests[0];
    const whitelistStatus = resolveWhitelistStatus(latest, now);
    return {
      id: asset.id,
      ip_cidr: asset.ipCidr,
      domain_name: asset.domainName,
      label: asset.label,
      environment: asset.environment,
      classification: asset.classification,
      notes: asset.notes,
      verified_at: asset.verifiedAt?.toISOString() ?? null,
      is_demo: asset.isDemo,
      whitelist_status: whitelistStatus,
      valid_until: latest?.validUntil?.toISOString() ?? null,
    };
  });
}

export async function getStakeholderActivities(id: string): Promise<StakeholderActivityDto[] | null> {
  const exists = await prisma.stakeholder.findFirst({ where: { id }, select: { id: true } });
  if (!exists) return null;
  const activities = await prisma.stakeholderActivity.findMany({
    where: { stakeholderId: id },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: { id: true, category: true, description: true, actorLabel: true, createdAt: true, isDemo: true },
  });
  return activities.map((activity) => ({
    id: activity.id, category: activity.category, description: activity.description,
    actor_label: activity.actorLabel, created_at: activity.createdAt.toISOString(), is_demo: activity.isDemo,
  }));
}

export async function listStakeholderSectors(): Promise<Array<{ id: string; code: string; name: string; badgeTone?: string | null }>> {
  return prisma.sector.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    select: { id: true, code: true, name: true, badgeTone: true },
  });
}
