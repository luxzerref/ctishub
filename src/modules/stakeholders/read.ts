import { Prisma, type Stakeholder } from "@prisma/client";

import { prisma } from "@/lib/prisma";

export const stakeholderSortFields = [
  "name",
  "code",
  "status",
  "created_at",
  "updated_at",
] as const;

export type StakeholderSortField = (typeof stakeholderSortFields)[number];
export type SortOrder = "asc" | "desc";

export type StakeholderListQuery = {
  page: number;
  pageSize: number;
  search: string;
  sectorId: string | null;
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
  | "status"
  | "createdAt"
  | "updatedAt"
> & {
  sector: { id: string; code: string; name: string } | null;
};

export type StakeholderReadDto = {
  id: string;
  stakeholder_code: string;
  name: string;
  legal_name: string | null;
  sector_id: string | null;
  sector: { id: string; code: string; name: string } | null;
  stakeholder_type: string | null;
  status: string;
  created_at: string;
  updated_at: string;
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
};

export type StakeholderListResult = {
  data: StakeholderReadDto[];
  meta: { page: number; page_size: number; total: number };
};

export class StakeholderQueryError extends Error {
  constructor(readonly field: string) {
    super(`Invalid query parameter: ${field}`);
  }
}

export function parseStakeholderListQuery(params: URLSearchParams): StakeholderListQuery {
  const readInteger = (name: string, fallback: number, maximum: number) => {
    const value = params.get(name);
    if (value === null) {
      return fallback;
    }
    if (!/^\d+$/.test(value)) {
      throw new StakeholderQueryError(name);
    }
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) {
      throw new StakeholderQueryError(name);
    }
    return parsed;
  };

  const search = params.get("search") ?? "";
  if (search.length > 160) {
    throw new StakeholderQueryError("search");
  }

  const sectorId = params.get("sector_id");
  if (sectorId !== null && !/^[A-Za-z0-9_-]{1,64}$/.test(sectorId)) {
    throw new StakeholderQueryError("sector_id");
  }

  const sort = params.get("sort") ?? "name";
  if (!(stakeholderSortFields as readonly string[]).includes(sort)) {
    throw new StakeholderQueryError("sort");
  }

  const order = params.get("order") ?? "asc";
  if (order !== "asc" && order !== "desc") {
    throw new StakeholderQueryError("order");
  }

  for (const unsupported of ["stage_id", "implementation_year", "workflow_version_id"]) {
    if (params.has(unsupported)) {
      throw new StakeholderQueryError(unsupported);
    }
  }

  return {
    page: readInteger("page", 1, 1_000_000),
    pageSize: readInteger("page_size", 20, 100),
    search,
    sectorId,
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
    stakeholder_type: record.stakeholderType,
    status: record.status,
    created_at: record.createdAt.toISOString(),
    updated_at: record.updatedAt.toISOString(),
  };
}

function buildWhere(query: StakeholderListQuery): Prisma.StakeholderWhereInput {
  return {
    ...(query.sectorId ? { sectorId: query.sectorId } : {}),
    ...(query.search
      ? {
          OR: [
            { name: { contains: query.search, mode: "insensitive" } },
            { code: { contains: query.search, mode: "insensitive" } },
            { legalName: { contains: query.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };
}

function buildOrderBy(query: StakeholderListQuery): Prisma.StakeholderOrderByWithRelationInput[] {
  const prismaField = query.sort === "created_at"
    ? "createdAt"
    : query.sort === "updated_at"
      ? "updatedAt"
      : query.sort;
  return [{ [prismaField]: query.order }, { id: "asc" }];
}

export async function listStakeholders(query: StakeholderListQuery): Promise<StakeholderListResult> {
  const where = buildWhere(query);
  const skip = (query.page - 1) * query.pageSize;
  const [records, total] = await prisma.$transaction([
    prisma.stakeholder.findMany({
      where,
      select: {
        id: true,
        code: true,
        name: true,
        legalName: true,
        stakeholderType: true,
        sectorId: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        sector: { select: { id: true, code: true, name: true } },
      },
      orderBy: buildOrderBy(query),
      skip,
      take: query.pageSize,
    }),
    prisma.stakeholder.count({ where }),
  ]);

  return {
    data: records.map(toStakeholderReadDto),
    meta: { page: query.page, page_size: query.pageSize, total },
  };
}

export async function getStakeholderById(id: string): Promise<StakeholderReadDto | null> {
  const record = await prisma.stakeholder.findUnique({
    where: { id },
    select: {
      id: true,
      code: true,
      name: true,
      legalName: true,
      stakeholderType: true,
      sectorId: true,
      status: true,
      createdAt: true,
      updatedAt: true,
      sector: { select: { id: true, code: true, name: true } },
    },
  });
  return record ? toStakeholderReadDto(record) : null;
}

export async function getStakeholderProgress(id: string): Promise<StakeholderProgressDto | null> {
  const stakeholder = await prisma.stakeholder.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!stakeholder) {
    return null;
  }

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
        select: {
          id: true,
          action: true,
          createdAt: true,
          stage: { select: { name: true } },
        },
      },
    },
  });

  return {
    workflow_instances: instances.map((instance) => ({
      id: instance.id,
      status: instance.status,
      workflow_code: instance.workflowVersion.workflowDefinition.code,
      workflow_name: instance.workflowVersion.workflowDefinition.name,
      workflow_version: instance.workflowVersion.version,
      is_demo:
        instance.workflowVersion.workflowDefinition.code.startsWith("DEMO-") ||
        instance.workflowVersion.name?.includes("DEMO ONLY") === true ||
        instance.workflowVersion.description?.includes("Synthetic") === true,
      current_stage: instance.currentStage
        ? {
            id: instance.currentStage.id,
            code: instance.currentStage.code,
            label: instance.currentStage.name,
            sort_order: instance.currentStage.sortOrder,
          }
        : null,
      events: instance.stageEvents.map((event) => ({
        id: event.id,
        action: event.action,
        stage_label: event.stage.name,
        created_at: event.createdAt.toISOString(),
      })),
    })),
  };
}

export async function listStakeholderSectors(): Promise<Array<{ id: string; code: string; name: string }>> {
  return prisma.sector.findMany({
    orderBy: { name: "asc" },
    select: { id: true, code: true, name: true },
  });
}
