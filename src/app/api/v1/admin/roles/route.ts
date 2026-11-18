import { adminRequest, jsonObject } from "@/modules/admin/common";
import { createRoleAdmin, listRolesAdmin, parseRoleCreate } from "@/modules/admin/roles";

export async function GET() {
  return adminRequest("administration:manage-roles", "list roles", async () =>
    Response.json({ data: await listRolesAdmin() }));
}

export async function POST(request: Request) {
  return adminRequest("administration:manage-roles", "create role", async (actor) => {
    const input = parseRoleCreate(await jsonObject(request, ["code", "name", "description", "permission_ids"]));
    const id = await createRoleAdmin(input, actor.id);
    return Response.json({ data: { id } }, { status: 201 });
  });
}
