import { adminRequest, jsonObject } from "@/modules/admin/common";
import { deleteSectorAdmin, parseSectorUpdate, updateSectorAdmin } from "@/modules/admin/sectors";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminRequest("administration:manage-master-data", "update sector", async (actor) => {
    const input = parseSectorUpdate(await jsonObject(request, ["code", "expected_code", "confirm_code_change", "name", "description", "is_active", "import_alias", "badge_tone"]));
    const id = await updateSectorAdmin((await params).id, input, actor.id);
    return Response.json({ data: { id } });
  });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminRequest("administration:manage-master-data", "delete sector", async (actor) => {
    const id = await deleteSectorAdmin((await params).id, actor.id);
    return Response.json({ data: { id } });
  });
}
