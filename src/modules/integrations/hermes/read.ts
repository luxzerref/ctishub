import {
  getActivity,
  listActivities,
  listUpcomingActivities,
  parseActivityListQuery,
  ActivityQueryError,
} from "@/modules/activities/read";
import {
  getDashboardActivitySummary,
  getDashboardSummary,
  getDashboardVmSummary,
  getRecentStakeholderActivity,
  parseDashboardFilters,
  stakeholderMetricsUnavailable,
} from "@/modules/dashboard/summary";
import { getVmAsset, listVmAssets } from "@/modules/infrastructure/vm-assets/read";
import { parseVmAssetListQuery, VmAssetInputError } from "@/modules/infrastructure/vm-assets/contract";
import {
  getStakeholderOverview,
  listStakeholders,
  parseStakeholderListQuery,
  StakeholderQueryError,
} from "@/modules/stakeholders/read";
import { assertHermesPermission, HermesGatewayError, type HermesRequestContext } from "@/modules/integrations/hermes/gateway";

export { ActivityQueryError, StakeholderQueryError, VmAssetInputError };

export async function getHermesDashboard(context: HermesRequestContext, searchParams: URLSearchParams) {
  assertHermesPermission(context, "dashboard:read");
  const filters = parseDashboardFilters(searchParams);
  const hasStakeholders = context.actor.permissions.has("stakeholders:read") &&
    context.client.scopes.includes("stakeholders:read");
  const hasActivities = context.actor.permissions.has("activities:read") &&
    context.client.scopes.includes("activities:read");
  const hasVmAssets = context.actor.permissions.has("vm-assets:read") &&
    context.client.scopes.includes("vm-assets:read");
  const canReadHistory = context.actor.permissions.has("stakeholder-activity:read") &&
    context.client.scopes.includes("stakeholder-activity:read");

  const [stakeholderSummary, activities, vmInventory, recentActivity] = await Promise.all([
    hasStakeholders ? getDashboardSummary(filters) : Promise.resolve(stakeholderMetricsUnavailable()),
    hasActivities ? getDashboardActivitySummary() : Promise.resolve(null),
    hasVmAssets ? getDashboardVmSummary() : Promise.resolve(null),
    hasStakeholders && canReadHistory ? getRecentStakeholderActivity() : Promise.resolve(null),
  ]);
  const unavailableMetrics = stakeholderSummary.unavailable_metrics.filter((metric) =>
    metric !== "Agenda Kegiatan" &&
    metric !== "Total dan status inventaris VM" &&
    (metric !== "Aktivitas terbaru" || !recentActivity),
  );
  if (!activities) unavailableMetrics.push("Agenda Kegiatan");
  if (!vmInventory) unavailableMetrics.push("Ringkasan VM");
  const timestamps = [
    stakeholderSummary.stakeholders?.data_updated_at,
    activities?.data_updated_at,
    vmInventory?.data_updated_at,
  ].filter((value): value is string => value !== null && value !== undefined);

  return {
    ...stakeholderSummary,
    activities: activities
      ? {
          upcoming: activities.upcoming.map(({ id, starts_at, ends_at, status }) => ({
            id,
            starts_at,
            ends_at,
            status,
          })),
          data_updated_at: activities.data_updated_at,
        }
      : null,
    vm_inventory: vmInventory,
    recent_activity: recentActivity?.map(({ id, category, created_at }) => ({ id, category, created_at })) ?? null,
    unavailable_metrics: unavailableMetrics,
    data_updated_at: timestamps.sort((left, right) => Date.parse(right) - Date.parse(left))[0] ?? null,
    generated_at: new Date().toISOString(),
  };
}

export async function listHermesStakeholders(context: HermesRequestContext, searchParams: URLSearchParams) {
  assertHermesPermission(context, "stakeholders:read");
  const query = parseStakeholderListQuery(searchParams);
  if (query.includeArchived) assertHermesPermission(context, "stakeholders:restore");
  const result = await listStakeholders(query, { nda: false, ip: false });
  return {
    data: result.data.map((row) => ({
      id: row.id,
      stakeholder_code: row.stakeholder_code,
      name: row.name,
      sector_id: row.sector_id,
      sector: row.sector,
      stakeholder_type: row.stakeholder_type,
      status: row.status,
      submitted_at: row.submitted_at,
      implemented_at: row.implemented_at,
      implementation_stage: row.implementation_stage,
    })),
    meta: result.meta,
    summary: result.summary,
    filters: result.filters,
  };
}

export async function getHermesStakeholder(context: HermesRequestContext, id: string) {
  assertHermesPermission(context, "stakeholders:read");
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) throw new HermesGatewayError(400, "INVALID_FIELD");
  const stakeholder = await getStakeholderOverview(id, { csirt: false });
  if (!stakeholder) {
    throw new HermesGatewayError(404, "NOT_FOUND");
  }
  if (stakeholder.archived_at) assertHermesPermission(context, "stakeholders:restore");
  if (stakeholder.stakeholder_type && stakeholder.stakeholder_type !== "organization") {
    throw new HermesGatewayError(404, "NOT_FOUND");
  }
  return {
    id: stakeholder.id,
    stakeholder_code: stakeholder.stakeholder_code,
    name: stakeholder.name,
    sector_id: stakeholder.sector_id,
    sector: stakeholder.sector,
    stakeholder_type: stakeholder.stakeholder_type,
    status: stakeholder.status,
    submitted_at: stakeholder.submitted_at,
    implemented_at: stakeholder.implemented_at,
    created_at: stakeholder.created_at,
    updated_at: stakeholder.updated_at,
  };
}

function safeActivity(value: {
  id: string;
  title: string;
  activity_type: string;
  starts_at: string;
  ends_at: string | null;
  status: string;
}) {
  return {
    id: value.id,
    title: value.title,
    activity_type: value.activity_type,
    starts_at: value.starts_at,
    ends_at: value.ends_at,
    status: value.status,
  };
}

export async function listHermesActivities(context: HermesRequestContext, searchParams: URLSearchParams) {
  assertHermesPermission(context, "activities:read");
  const query = parseActivityListQuery(searchParams);
  if (query.includeArchived) assertHermesPermission(context, "activities:restore");
  if (query.stakeholderId) assertHermesPermission(context, "stakeholders:read");
  const result = await listActivities(query, { stakeholders: false });
  return {
    data: result.data.map(safeActivity),
    meta: result.meta,
    summary: result.summary,
    filters: result.filters,
  };
}

export async function listHermesUpcomingActivities(context: HermesRequestContext) {
  assertHermesPermission(context, "activities:read");
  return (await listUpcomingActivities()).map(safeActivity);
}

export async function getHermesActivity(context: HermesRequestContext, id: string) {
  assertHermesPermission(context, "activities:read");
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) throw new HermesGatewayError(400, "INVALID_FIELD");
  const includeArchived = context.actor.permissions.has("activities:restore") &&
    context.client.scopes.includes("activities:restore");
  const activity = await getActivity(id, includeArchived, { stakeholders: false });
  return activity ? safeActivity(activity) : null;
}

function safeVmMetadata(row: {
  id: string;
  assetCode: string;
  name: string;
  operatingSystem: string | null;
  hypervisor: string | null;
  environment: string | null;
  vCPU: number | null;
  ramGB: { toString(): string } | null;
  storageGB: { toString(): string } | null;
  status: string;
  createdAt: Date;
  updatedAt: Date;
  archivedAt?: Date | null;
}) {
  return {
    id: row.id,
    asset_code: row.assetCode,
    name: row.name,
    operating_system: row.operatingSystem,
    hypervisor: row.hypervisor,
    environment: row.environment,
    v_cpu: row.vCPU,
    ram_gb: row.ramGB?.toString() ?? null,
    storage_gb: row.storageGB?.toString() ?? null,
    status: row.status,
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
    ...(row.archivedAt !== undefined ? { archived_at: row.archivedAt?.toISOString() ?? null } : {}),
  };
}

export async function listHermesVmAssets(context: HermesRequestContext, searchParams: URLSearchParams) {
  assertHermesPermission(context, "vm-assets:read");
  for (const key of searchParams.keys()) {
    if (!["limit", "cursor", "status", "include_archived"].includes(key)) {
      throw new HermesGatewayError(400, "INVALID_QUERY");
    }
  }
  const includeArchivedValue = searchParams.get("include_archived") ?? "false";
  if (includeArchivedValue !== "true" && includeArchivedValue !== "false") {
    throw new HermesGatewayError(400, "INVALID_QUERY");
  }
  const includeArchived = includeArchivedValue === "true";
  if (includeArchived) assertHermesPermission(context, "vm-assets:restore");
  const queryParams = new URLSearchParams(searchParams);
  queryParams.delete("include_archived");
  const query = parseVmAssetListQuery(queryParams);
  const result = await listVmAssets(query, includeArchived);
  return {
    data: result.data.map((row) => safeVmMetadata(row)),
    next_cursor: result.next_cursor,
  };
}

export async function getHermesVmAsset(context: HermesRequestContext, id: string) {
  assertHermesPermission(context, "vm-assets:read");
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) throw new HermesGatewayError(400, "INVALID_FIELD");
  const record = await getVmAsset(id);
  return record ? safeVmMetadata(record) : null;
}
