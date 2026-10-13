import { NextRequest, NextResponse } from "next/server";

import { stakeholderApiError } from "@/modules/stakeholders/http";
import { requireServerPermission } from "@/modules/auth/authorization";
import {
  DashboardQueryError,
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

  const summary = stakeholderAuthorization.ok
    ? await getDashboardSummary(filters)
    : stakeholderMetricsUnavailable();
  return NextResponse.json({ data: summary });
}
