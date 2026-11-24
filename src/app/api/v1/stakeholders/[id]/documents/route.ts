import { requireServerPermission } from "@/modules/auth/authorization";
import { documentGroups } from "@/modules/documents/catalog";
import { getStakeholderLinkedDocuments } from "@/modules/documents/stakeholder-documents";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function error(status: number, code: string, message: string): Response {
  return Response.json({ error: { code, message } }, {
    status, headers: { "Cache-Control": "private, no-store" },
  });
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  if (process.env.CTIS_DOCUMENT_REGISTRY_ENABLED !== "true") {
    return error(503, "REGISTRY_DISABLED", "Daftar dokumen terkait belum diaktifkan.");
  }
  const { id } = await context.params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return error(404, "NOT_FOUND", "Stakeholder tidak ditemukan.");

  // Cross-module metadata remains restricted to document admins until
  // per-record document ACLs exist; do not expose sensitive NDA names broadly.
  for (const permission of [
    "stakeholders:read", "documents:read", "administration:manage-master-data",
    "activities:read",
  ]) {
    const grant = await requireServerPermission(permission);
    if (!grant.ok) return error(grant.status, "FORBIDDEN", "Akses dokumen terkait ditolak.");
  }
  const permissions = await Promise.all([
    requireServerPermission("stakeholder-nda:read"),
    requireServerPermission("stakeholders:read"),
    requireServerPermission("administration:read"),
  ]);
  const [nda, stakeholder, internal] = permissions.map(grant => grant.ok);
  const allowedFolderKeys = documentGroups.flatMap(group => group.folders
    .filter(folder => folder.key === "nda-pks" ? nda :
      group.key === "stakeholder" ? stakeholder : internal)
    .map(folder => folder.key));

  try {
    const data = await getStakeholderLinkedDocuments(id, allowedFolderKeys);
    if (!data) return error(404, "NOT_FOUND", "Stakeholder tidak ditemukan.");
    return Response.json({ data }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (caught) {
    console.error("Stakeholder linked document listing failed.", {
      errorName: caught instanceof Error ? caught.name : "UnknownError",
    });
    return error(500, "DOCUMENTS_UNAVAILABLE", "Daftar dokumen terkait gagal dimuat.");
  }
}
