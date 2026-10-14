import { NextRequest, NextResponse } from "next/server";

import { stakeholderApiError } from "@/modules/stakeholders/http";
import { requireServerPermission } from "@/modules/auth/authorization";
import {
  DashboardQueryError,
  getRecentStakeholderActivity,
  getDashboardSummary,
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

  const stakeholderAuthorization = await requireServerPermission("stakeholders:read");
  if (!stakeholderAuthorization.ok && stakeholderAuthorization.status === 401) {
    return stakeholderApiError(401, "UNAUTHORIZED", "Dashboard access is not allowed.");
  }

  if (!stakeholderAuthorization.ok) {
    return NextResponse.json({ data: stakeholderMetricsUnavailable() });
  }

  const activityAuthorization = await requireServerPermission("stakeholder-activity:read");
  if (!activityAuthorization.ok && activityAuthorization.status === 401) {
    return stakeholderApiError(401, "UNAUTHORIZED", "Dashboard access is not allowed.");
  }

  const summary = await getDashboardSummary(filters);
  const recentActivity = activityAuthorization.ok ? await getRecentStakeholderActivity() : null;
  const unavailableMetrics = activityAuthorization.ok
    ? summary.unavailable_metrics.filter((metric) => metric !== "Aktivitas terbaru")
    : summary.unavailable_metrics;
  return NextResponse.json({
    data: {
      ...summary,
      recent_activity: recentActivity,
      unavailable_metrics: unavailableMetrics,
    },
  });
}
