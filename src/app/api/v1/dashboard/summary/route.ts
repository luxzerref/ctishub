import { NextRequest, NextResponse } from "next/server";

import { stakeholderApiError } from "@/modules/stakeholders/http";
import { requireServerPermission } from "@/modules/auth/authorization";
import {
  DashboardQueryError,
  getDashboardActivitySummary,
  getRecentStakeholderActivity,
  getDashboardSummary,
  getDashboardVmSummary,
  parseDashboardFilters,
  stakeholderMetricsUnavailable,
} from "@/modules/dashboard/summary";

export async function GET(request: NextRequest) {
  const dashboardAuthorization = await requireServerPermission("dashboard:read");
  if (!dashboardAuthorization.ok) {
    const status = dashboardAuthorization.status;
    return stakeholderApiError(status, status === 401 ? "UNAUTHORIZED" : "FORBIDDEN", "Dashboard access is not allowed.");
  }

  let filters;
  try {
    filters = parseDashboardFilters(request.nextUrl.searchParams);
  } catch (error) {
    if (error instanceof DashboardQueryError) {
      return stakeholderApiError(400, "INVALID_QUERY", `Invalid query parameter: ${error.field}`);
    }
    throw error;
  }

  const [stakeholderAuthorization, activityAuthorization, vmAuthorization] = await Promise.all([
    requireServerPermission("stakeholders:read"),
    requireServerPermission("activities:read"),
    requireServerPermission("vm-assets:read"),
  ]);
  if ([stakeholderAuthorization, activityAuthorization, vmAuthorization].some(
    (authorization) => !authorization.ok && authorization.status === 401,
  )) {
    return stakeholderApiError(401, "UNAUTHORIZED", "Dashboard access is not allowed.");
  }

  try {
    const [summary, activities, vmInventory, activityHistoryAuthorization] = await Promise.all([
      stakeholderAuthorization.ok ? getDashboardSummary(filters) : Promise.resolve(stakeholderMetricsUnavailable()),
      activityAuthorization.ok ? getDashboardActivitySummary() : Promise.resolve(null),
      vmAuthorization.ok ? getDashboardVmSummary() : Promise.resolve(null),
      stakeholderAuthorization.ok
        ? requireServerPermission("stakeholder-activity:read")
        : Promise.resolve(null),
    ]);
    if (activityHistoryAuthorization && !activityHistoryAuthorization.ok && activityHistoryAuthorization.status === 401) {
      return stakeholderApiError(401, "UNAUTHORIZED", "Dashboard access is not allowed.");
    }
    const recentActivity = activityHistoryAuthorization?.ok ? await getRecentStakeholderActivity() : null;
    const unavailableMetrics = summary.unavailable_metrics.filter((metric) =>
      metric !== "Agenda Kegiatan" &&
      metric !== "Total dan status inventaris VM" &&
      (metric !== "Aktivitas terbaru" || !recentActivity),
    );
    if (!activities) unavailableMetrics.push("Agenda Kegiatan memerlukan activities:read");
    if (!vmInventory) unavailableMetrics.push("Ringkasan VM memerlukan vm-assets:read");
    const timestamps = [
      summary.stakeholders?.data_updated_at,
      activities?.data_updated_at,
      vmInventory?.data_updated_at,
    ].filter((value): value is string => value !== null && value !== undefined);
    return NextResponse.json({
      data: {
        ...summary,
        activities,
        vm_inventory: vmInventory,
        recent_activity: recentActivity,
        unavailable_metrics: unavailableMetrics,
        data_updated_at: timestamps.sort((left, right) => Date.parse(right) - Date.parse(left))[0] ?? null,
        generated_at: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error("Dashboard summary query failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return stakeholderApiError(500, "INTERNAL_ERROR", "Dashboard summary could not be loaded.");
  }
}
