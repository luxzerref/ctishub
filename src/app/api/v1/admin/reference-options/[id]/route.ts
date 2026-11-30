import { adminRequest, jsonObject } from "@/modules/admin/common";
import { deleteReferenceOption, parseReferenceUpdate, updateReferenceOption } from "@/modules/admin/reference-options";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminRequest("administration:manage-master-data", "update reference option", async (actor) => {
    const input = parseReferenceUpdate(await jsonObject(request, [
      "code", "expected_code", "confirm_code_change", "label", "description", "sort_order", "is_active", "sector_id", "supervisor_id", "import_alias", "badge_tone",
    ]));
    const id = await updateReferenceOption((await params).id, input, actor.id);
    return Response.json({ data: { id } });
  });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminRequest("administration:manage-master-data", "delete reference option", async (actor) => {
    const id = await deleteReferenceOption((await params).id, actor.id);
    return Response.json({ data: { id } });
  });
}
