import { adminRequest, jsonObject } from "@/modules/admin/common";
import { parseUserUpdate, updateUserAdmin } from "@/modules/admin/users";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminRequest("administration:manage-users", "update user", async (actor) => {
    const input = parseUserUpdate(await jsonObject(request, ["email", "full_name", "is_active", "new_password", "role_ids"]));
    const id = await updateUserAdmin((await params).id, input, actor.id);
    return Response.json({ data: { id } });
  });
}
