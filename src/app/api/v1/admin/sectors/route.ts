import { adminRequest, jsonObject } from "@/modules/admin/common";
import { createSectorAdmin, listSectorsAdmin, parseSectorCreate } from "@/modules/admin/sectors";

export async function GET() {
  return adminRequest("administration:manage-master-data", "list sectors", async () =>
    Response.json({ data: await listSectorsAdmin() }));
}

export async function POST(request: Request) {
  return adminRequest("administration:manage-master-data", "create sector", async (actor) => {
    const input = parseSectorCreate(await jsonObject(request, ["code", "name", "description", "is_active", "import_alias", "badge_tone"]));
    const id = await createSectorAdmin(input, actor.id);
    return Response.json({ data: { id } }, { status: 201 });
  });
}
