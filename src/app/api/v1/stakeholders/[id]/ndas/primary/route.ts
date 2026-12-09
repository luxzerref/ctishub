import { requireServerPermission } from "@/modules/auth/authorization";
import { documentUploadIsSameOrigin } from "@/modules/documents/upload-validation";
import { readRegistryJson, RegistryError } from "@/modules/documents/registry-validation";
import { stakeholderApiError, stakeholderMutationErrorResponse } from "@/modules/stakeholders/http";
import { ndaPrimaryPermissions, parsePrimaryNdaInput, selectPrimaryNda } from "@/modules/stakeholders/nda-primary-service";

export const runtime = "nodejs";
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (process.env.CTIS_DOCUMENT_REGISTRY_ENABLED !== "true") return stakeholderApiError(503, "REGISTRY_DISABLED", "Registrasi dokumen belum aktif.");
  if (!documentUploadIsSameOrigin(request)) return stakeholderApiError(403, "INVALID_ORIGIN", "Permintaan lintas situs ditolak.");
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") return stakeholderApiError(415, "INVALID_BODY", "Gunakan JSON.");
  const { id } = await context.params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return stakeholderApiError(404, "NOT_FOUND", "Stakeholder tidak ditemukan.");
  const auth = await requireServerPermission("stakeholder-nda:update");
  if (!auth.ok) return stakeholderApiError(auth.status, "FORBIDDEN", "Izin pemilihan NDA ditolak.");
  if (!ndaPrimaryPermissions.every(permission => auth.actor.permissions.has(permission))) return stakeholderApiError(403, "FORBIDDEN", "Izin pemilihan NDA ditolak.");
  try {
    const result = await selectPrimaryNda(id, parsePrimaryNdaInput(await readRegistryJson(request)), auth.actor.id);
    return Response.json({ data: result }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof RegistryError) return stakeholderApiError(error.status, error.code, "Permintaan tidak valid.");
    return stakeholderMutationErrorResponse(error, "Select primary NDA");
  }
}
