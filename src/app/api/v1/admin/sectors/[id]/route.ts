import { adminRequest, jsonObject } from "@/modules/admin/common";
import { parseSectorUpdate, updateSectorAdmin } from "@/modules/admin/sectors";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminRequest("administration:manage-master-data", "update sector", async (actor) => {
    const input = parseSectorUpdate(await jsonObject(request, ["name", "description", "is_active"]));
    const id = await updateSectorAdmin((await params).id, input, actor.id);
    return Response.json({ data: { id } });
  });
}
