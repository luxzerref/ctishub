import { requireServerPermission } from "@/modules/auth/authorization";
import {
  listStakeholderIpInventory,
} from "@/modules/infrastructure/stakeholder-ip-assets";
import {
  infrastructureApiError,
  permissionError,
} from "@/modules/infrastructure/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  // Inventory names and IP ranges are private cross-stakeholder information.
  for (const required of ["infrastructure:read", "stakeholders:read", "stakeholder-ip:read"]) {
    const permission = await requireServerPermission(required);
    if (!permission.ok) return permissionError(permission.status);
  }

  const params = new URL(request.url).searchParams;
  const rawLimit = params.get("limit") ?? "100";
  const limit = Number(rawLimit);
  const cursor = params.get("cursor") ?? undefined;
  if (!/^\d{1,3}$/.test(rawLimit) || !Number.isInteger(limit) ||
      limit < 1 || limit > 100 || (cursor && !/^[A-Za-z0-9_-]{1,64}$/.test(cursor))) {
    return infrastructureApiError(400, "INVALID_QUERY", "Invalid inventory cursor or page size.");
  }
  if ([...params.keys()].some(key => key !== "limit" && key !== "cursor")) {
    return infrastructureApiError(400, "INVALID_QUERY", "Unexpected inventory filter.");
  }

  try {
    const page = await listStakeholderIpInventory(limit, cursor);
    return Response.json(page, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (caught) {
    console.error("Stakeholder IP inventory query failed.", {
      errorName: caught instanceof Error ? caught.name : "UnknownError",
    });
    return infrastructureApiError(500, "INTERNAL_ERROR", "Aset IP stakeholder belum dapat ditampilkan.");
  }
}
