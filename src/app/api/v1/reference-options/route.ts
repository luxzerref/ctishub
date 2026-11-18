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
    const data = await listActiveReferenceOptions(category);
    return Response.json({ data }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Reference options list failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return Response.json({ error: { code: "INTERNAL_ERROR" } }, { status: 500 });
  }
}
