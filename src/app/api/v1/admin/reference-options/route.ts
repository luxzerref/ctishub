import { adminRequest, jsonObject } from "@/modules/admin/common";
import {
  createReferenceOption, listReferenceOptionsAdmin,
  parseReferenceCategory, parseReferenceCreate,
} from "@/modules/admin/reference-options";

export async function GET(request: Request) {
  return adminRequest("administration:manage-master-data", "list reference options", async () => {
    const category = parseReferenceCategory(new URL(request.url).searchParams.get("category"));
    return Response.json({ data: await listReferenceOptionsAdmin(category) }, {
      headers: { "Cache-Control": "no-store" },
    });
  });
}

export async function POST(request: Request) {
  return adminRequest("administration:manage-master-data", "create reference option", async (actor) => {
    const input = parseReferenceCreate(await jsonObject(request, [
      "category", "code", "label", "description", "sort_order", "is_active", "sector_id", "supervisor_id", "import_alias", "badge_tone",
    ]));
    const id = await createReferenceOption(input, actor.id);
    return Response.json({ data: { id } }, { status: 201 });
  });
}
