import { requireServerPermission } from "@/modules/auth/authorization";
import { resolveDocumentFolder } from "@/modules/documents/catalog";

export type FileActionAccess =
  | { ok: true; actorId: string }
  | { ok: false; status: 400 | 401 | 403; message: string };

/**
 * Until record-level ACLs are deployed, all binary reads and archive actions
 * are restricted to document administrators plus the category's domain grant.
 * Ordinary documents:read users never get a binary download.
 */
export async function authorizeDocumentAction(
  folderKey: string,
  action: "read" | "archive",
): Promise<FileActionAccess> {
  const folder = resolveDocumentFolder(folderKey);
  if (!folder) return { ok: false, status: 400, message: "Kategori dokumen tidak valid." };
  for (const permission of ["documents:read", "administration:manage-master-data"]) {
    const result = await requireServerPermission(permission);
    if (!result.ok) return {
      ok: false, status: result.status, message: "Akses dokumen dibatasi untuk administrator.",
    };
  }
  const category = action === "read"
    ? folder.key === "nda-pks" ? "stakeholder-nda:read"
      : folder.group === "stakeholder" ? "stakeholders:read" : "administration:read"
    : folder.key === "nda-pks" ? "stakeholder-nda:create"
      : folder.group === "stakeholder" ? "stakeholders:update" : "administration:read";
  const result = await requireServerPermission(category);
  if (!result.ok) return {
    ok: false, status: result.status, message: "Izin kategori dokumen tidak tersedia.",
  };
  if (action === "archive") {
    for (const permission of ["stakeholders:read", "activities:read"]) {
      const grant = await requireServerPermission(permission);
      if (!grant.ok) return {
        ok: false, status: grant.status, message: "Akses referensi dokumen diperlukan.",
      };
    }
  }
  return { ok: true, actorId: result.actor.id };
}
