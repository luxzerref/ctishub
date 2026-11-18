import { adminRequest, jsonObject } from "@/modules/admin/common";
import { parseRoleUpdate, updateRoleAdmin } from "@/modules/admin/roles";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminRequest("administration:manage-roles", "update role", async (actor) => {
    const input = parseRoleUpdate(await jsonObject(request, ["name", "description", "is_active", "permission_ids"]));
    const id = await updateRoleAdmin((await params).id, input, actor.id);
    return Response.json({ data: { id } });
  });
}
