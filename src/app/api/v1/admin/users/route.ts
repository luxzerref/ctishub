import { adminRequest, jsonObject } from "@/modules/admin/common";
import { createUserAdmin, listUsersAdmin, parseUserCreate } from "@/modules/admin/users";

export async function GET() {
  return adminRequest("administration:manage-users", "list users", async () =>
    Response.json({ data: await listUsersAdmin() }));
}

export async function POST(request: Request) {
  return adminRequest("administration:manage-users", "create user", async (actor) => {
    const input = parseUserCreate(await jsonObject(request, ["email", "full_name", "password", "role_ids"]));
    const id = await createUserAdmin(input, actor.id);
    return Response.json({ data: { id } }, { status: 201 });
  });
}
