import { Prisma, type CtisActivity } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { activityStatuses } from "@/modules/activities/contract";
import { jakartaDateToUtc } from "@/modules/activities/time";
import { isImportedAllDay } from "@/modules/activities/ics-import-shared";

export const activitySortFields = ["title", "activity_type", "starts_at", "status", "pic_name"] as const;
export type ActivitySortField = (typeof activitySortFields)[number];
export type ActivitySortOrder = "asc" | "desc";

export type ActivityFilters = {
  search: string;
  activityType: string | null;
  status: (typeof activityStatuses)[number] | null;
  month: number | null;
  year: number | null;
  stakeholderId: string | null;
  pic: string;
  from: Date | null;
  to: Date | null;
};

export type ActivityListQuery = ActivityFilters & {
  page: number;
  pageSize: number;
  includeArchived: boolean;
  sort: ActivitySortField;
  order: ActivitySortOrder;
};

export type ActivityStakeholderDto = { id: string; name: string; code: string };
export type ActivityDto = {
  id: string;
  title: string;
  activity_type: string;
  description: string | null;
  starts_at: string;
  ends_at: string | null;
  all_day?: true;
  pic_name: string | null;
  method: string | null;
  location: string | null;
  meeting_url: string | null;
  status: string;
  result_notes: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  stakeholders: ActivityStakeholderDto[];
};

export type ActivityListResult = {
  data: ActivityDto[];
  meta: { page: number; page_size: number; total: number };
  summary: {
    total: number;
    status_counts: Record<(typeof activityStatuses)[number], number>;
  };
  filters: {
    activity_types: readonly string[];
    statuses: readonly string[];
  };
  access: { stakeholders: boolean };
};

export class ActivityQueryError extends Error {
  constructor(readonly field: string) {
    super(`Invalid query parameter: ${field}`);
  }
}

function readInteger(
  params: URLSearchParams,
  name: string,
  fallback: number | null,
  minimum: number,
  maximum: number,
): number | null {
  const value = params.get(name);
  if (value === null || value === "") return fallback;
  if (!/^\d+$/.test(value)) throw new ActivityQueryError(name);
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < minimum || parsed > maximum) {
    throw new ActivityQueryError(name);
  }
  return parsed;
}

function readId(params: URLSearchParams, name: string): string | null {
  const value = params.get(name);
  if (value !== null && !/^[A-Za-z0-9_-]{1,64}$/.test(value)) throw new ActivityQueryError(name);
  return value;
}

function readEnum<T extends readonly string[]>(
  params: URLSearchParams,
  name: string,
  values: T,
): T[number] | null {
  const value = params.get(name);
  if (value === null || value === "") return null;
  if (!values.includes(value)) throw new ActivityQueryError(name);
  return value;
}

function readActivityTypeCode(params: URLSearchParams): string | null {
  const value = params.get("activity_type");
  if (value === null || value === "") return null;
  if (!/^[A-Z][A-Z0-9_]{1,63}$/.test(value)) throw new ActivityQueryError("activity_type");
  return value;
}

function readDateTime(params: URLSearchParams, name: string): Date | null {
  const value = params.get(name);
  if (value === null) return null;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) {
    throw new ActivityQueryError(name);
  }
  const parsed = new Date(value);
  const localTime = new Date(`${value.slice(0, 19)}Z`);
  if (
    Number.isNaN(parsed.getTime()) ||
    Number.isNaN(localTime.getTime()) ||
    localTime.toISOString().slice(0, 19) !== value.slice(0, 19)
  ) {
    throw new ActivityQueryError(name);
  }
  return parsed;
}

function assertSupportedParameters(params: URLSearchParams, allowed: readonly string[]) {
  const supported = new Set(allowed);
  for (const key of params.keys()) {
    if (!supported.has(key)) throw new ActivityQueryError(key);
  }
}

function readCommonFilters(params: URLSearchParams): ActivityFilters {
  const search = params.get("search") ?? "";
  const pic = params.get("pic") ?? "";
  if (search.length > 160) throw new ActivityQueryError("search");
  if (pic.length > 160) throw new ActivityQueryError("pic");

  const month = readInteger(params, "month", null, 1, 12);
  const year = readInteger(params, "year", null, 2000, 2200);
  const from = readDateTime(params, "from");
  const to = readDateTime(params, "to");
  if (from && to && from >= to) throw new ActivityQueryError("to");
  if (month !== null && year === null) throw new ActivityQueryError("year");

  return {
    search,
    activityType: readActivityTypeCode(params),
    status: readEnum(params, "status", activityStatuses),
    month,
    year,
    stakeholderId: readId(params, "stakeholder_id"),
    pic,
    from,
    to,
  };
}

export function parseActivityListQuery(params: URLSearchParams): ActivityListQuery {
  assertSupportedParameters(params, [
    "page",
    "page_size",
    "search",
    "activity_type",
    "status",
    "month",
    "year",
    "stakeholder_id",
    "pic",
    "include_archived",
    "sort",
    "order",
  ]);
  const sort = params.get("sort") ?? "starts_at";
  if (!(activitySortFields as readonly string[]).includes(sort)) throw new ActivityQueryError("sort");
  const order = params.get("order") ?? "desc";
  if (order !== "asc" && order !== "desc") throw new ActivityQueryError("order");
  const includeArchivedValue = params.get("include_archived") ?? "false";
  if (includeArchivedValue !== "true" && includeArchivedValue !== "false") {
    throw new ActivityQueryError("include_archived");
  }
  return {
    ...readCommonFilters(params),
    page: readInteger(params, "page", 1, 1, 1_000_000) ?? 1,
    pageSize: readInteger(params, "page_size", 20, 1, 100) ?? 20,
    includeArchived: includeArchivedValue === "true",
    sort: sort as ActivitySortField,
    order,
  };
}

export function parseActivityCalendarQuery(params: URLSearchParams): ActivityFilters {
  assertSupportedParameters(params, [
    "from",
    "to",
    "search",
    "activity_type",
    "status",
    "stakeholder_id",
    "pic",
  ]);
  const filters = readCommonFilters(params);
  if (!filters.from || !filters.to) throw new ActivityQueryError("from/to");
  if (filters.to.getTime() - filters.from.getTime() > 93 * 24 * 60 * 60 * 1000) {
    throw new ActivityQueryError("date_range");
  }
  return filters;
}

function calendarRange(year: number, month: number | null): { gte: Date; lt: Date } {
  const firstDate = month === null
    ? `${year}-01-01`
    : `${year}-${String(month).padStart(2, "0")}-01`;
  const nextMonthDate = month === null
    ? `${year + 1}-01-01`
    : new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
  const gte = jakartaDateToUtc(firstDate);
  const lt = jakartaDateToUtc(nextMonthDate);
  if (!gte || !lt) throw new ActivityQueryError("month");
  return { gte, lt };
}

function whereForFilters(
  filters: ActivityFilters,
  includeArchived: boolean,
  includeStatus = true,
): Prisma.CtisActivityWhereInput {
  const scheduledRange =
    filters.year !== null ? calendarRange(filters.year, filters.month) : null;
  const startsAt: Prisma.DateTimeFilter<"CtisActivity"> = {
    ...(scheduledRange ?? {}),
    ...(filters.from ? { gte: filters.from } : {}),
    ...(filters.to ? { lt: filters.to } : {}),
  };
  if (scheduledRange && filters.from) startsAt.gte = filters.from > scheduledRange.gte ? filters.from : scheduledRange.gte;
  if (scheduledRange && filters.to) startsAt.lt = filters.to < scheduledRange.lt ? filters.to : scheduledRange.lt;

  return {
    archivedAt: includeArchived ? undefined : null,
    ...(filters.search
      ? {
          OR: [
            { title: { contains: filters.search, mode: "insensitive" } },
            { activityType: { contains: filters.search, mode: "insensitive" } },
            { picName: { contains: filters.search, mode: "insensitive" } },
            { description: { contains: filters.search, mode: "insensitive" } },
          ],
        }
      : {}),
    ...(filters.activityType ? { activityType: filters.activityType } : {}),
    ...(includeStatus && filters.status ? { status: filters.status } : {}),
    ...(filters.pic ? { picName: { contains: filters.pic, mode: "insensitive" } } : {}),
    ...(filters.stakeholderId
      ? { stakeholders: { some: { stakeholderId: filters.stakeholderId } } }
      : {}),
    ...(Object.keys(startsAt).length > 0 ? { startsAt } : {}),
  };
}

const activityInclude = {
  stakeholders: {
    select: {
      stakeholder: { select: { id: true, name: true, code: true } },
    },
  },
} satisfies Prisma.CtisActivityInclude;

export function toActivityDto(
  record: CtisActivity & { stakeholders?: Array<{ stakeholder: ActivityStakeholderDto }> },
  includeStakeholders: boolean,
): ActivityDto {
  return {
    id: record.id,
    title: record.title,
    activity_type: record.activityType,
    description: record.description,
    starts_at: record.startsAt.toISOString(),
    ends_at: record.endsAt?.toISOString() ?? null,
    ...(isImportedAllDay(record.importCode, record.startsAt, record.endsAt) ? { all_day: true as const } : {}),
    pic_name: record.picName,
    method: record.method,
    location: record.location,
    meeting_url: record.meetingUrl,
    status: record.status,
    result_notes: record.resultNotes,
    archived_at: record.archivedAt?.toISOString() ?? null,
    created_at: record.createdAt.toISOString(),
    updated_at: record.updatedAt.toISOString(),
    stakeholders: includeStakeholders ? (record.stakeholders ?? []).map(({ stakeholder }) => stakeholder) : [],
  };
}

export async function listActivities(
  query: ActivityListQuery,
  access: { stakeholders: boolean },
): Promise<ActivityListResult> {
  const where = whereForFilters(query, query.includeArchived);
  const summaryWhere = whereForFilters(query, query.includeArchived, false);
  const orderBy: Prisma.CtisActivityOrderByWithRelationInput = {
    [query.sort === "activity_type" ? "activityType" : query.sort === "starts_at" ? "startsAt" : query.sort === "pic_name" ? "picName" : query.sort]:
      query.order,
  };
  const [rows, total, summaryTotal, grouped, activityOptions] = await Promise.all([
    prisma.ctisActivity.findMany({
      where,
      include: access.stakeholders ? activityInclude : undefined,
      orderBy: [orderBy, { id: "asc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.ctisActivity.count({ where }),
    prisma.ctisActivity.count({ where: summaryWhere }),
    prisma.ctisActivity.groupBy({
      by: ["status"],
      where: summaryWhere,
      _count: { _all: true },
    }),
    prisma.referenceOption.findMany({
      where: { category: "activity_type", isActive: true },
      select: { code: true },
      orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
    }),
  ]);
  const statusCounts = Object.fromEntries(activityStatuses.map((status) => [status, 0])) as Record<
    (typeof activityStatuses)[number],
    number
  >;
  for (const item of grouped) {
    if ((activityStatuses as readonly string[]).includes(item.status)) {
      statusCounts[item.status as keyof typeof statusCounts] = item._count._all;
    }
  }

  return {
    data: rows.map((record) => toActivityDto(record, access.stakeholders)),
    meta: { page: query.page, page_size: query.pageSize, total },
    summary: { total: summaryTotal, status_counts: statusCounts },
    filters: { activity_types: activityOptions.map((option) => option.code), statuses: activityStatuses },
    access,
  };
}

export async function getActivity(
  id: string,
  includeArchived: boolean,
  access: { stakeholders: boolean },
): Promise<ActivityDto | null> {
  const record = await prisma.ctisActivity.findFirst({
    where: { id, archivedAt: includeArchived ? undefined : null },
    include: access.stakeholders ? activityInclude : undefined,
  });
  return record ? toActivityDto(record, access.stakeholders) : null;
}

export async function listCalendarActivities(
  filters: ActivityFilters,
  access: { stakeholders: boolean },
): Promise<ActivityDto[]> {
  const records = await prisma.ctisActivity.findMany({
    where: {
      AND: [
        whereForFilters({ ...filters, from: null, to: null }, false),
        { startsAt: { lt: filters.to! } },
        { OR: [
          { endsAt: { gt: filters.from! } },
          { endsAt: null, startsAt: { gte: filters.from! } },
        ] },
      ],
    },
    include: access.stakeholders ? activityInclude : undefined,
    orderBy: [{ startsAt: "asc" }, { id: "asc" }],
  });
  return records.map((record) => toActivityDto(record, access.stakeholders));
}

export async function listUpcomingActivities(limit = 10, now = new Date()): Promise<ActivityDto[]> {
  const upcomingStatuses = activityStatuses.filter((status) => status === "SCHEDULED" || status === "ONGOING");
  const records = await prisma.ctisActivity.findMany({
    where: {
      archivedAt: null,
      startsAt: { gte: now },
      status: { in: upcomingStatuses },
    },
    orderBy: [{ startsAt: "asc" }, { id: "asc" }],
    take: Math.min(Math.max(limit, 1), 50),
  });
  return records.map((record) => toActivityDto(record, false));
}

export async function searchActivityStakeholders(search: string) {
  const stakeholders = await prisma.stakeholder.findMany({
    where: {
      archivedAt: null,
      ...(search ? { name: { contains: search, mode: "insensitive" } } : {}),
    },
    select: { id: true, name: true, code: true },
    orderBy: { name: "asc" },
    take: 100,
  });
  return stakeholders;
}
