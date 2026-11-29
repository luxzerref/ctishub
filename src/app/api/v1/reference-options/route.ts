import { requireServerPermission } from "@/modules/auth/authorization";
import {
  listActiveReferenceOptions, parseReferenceCategory, referencePermission,
} from "@/modules/admin/reference-options";
import { AdminInputError } from "@/modules/admin/common";

export async function GET(request: Request) {
  let category;
  try {
    category = parseReferenceCategory(new URL(request.url).searchParams.get("category"));
  } catch (error) {
    if (error instanceof AdminInputError) {
      return Response.json({ error: { code: error.code } }, { status: error.status });
    }
    throw error;
  }
  const auth = await requireServerPermission(referencePermission(category));
  if (!auth.ok) return Response.json({
    error: { code: auth.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN" },
  }, { status: auth.status });

  try {
    const url = new URL(request.url);
    const sectorId = url.searchParams.get("sector_id");
    if (sectorId !== null && !/^[A-Za-z0-9_-]{1,64}$/.test(sectorId)) {
      return Response.json({ error: { code: "INVALID_SECTOR" } }, { status: 400 });
    }
    const data = await listActiveReferenceOptions(category, sectorId, url.searchParams.get("include_inactive") === "true");
    return Response.json({ data }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Reference options list failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return Response.json({ error: { code: "INTERNAL_ERROR" } }, { status: 500 });
  }
}
