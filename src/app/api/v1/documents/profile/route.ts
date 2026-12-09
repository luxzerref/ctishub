import { requireServerPermission } from "@/modules/auth/authorization";
import { resolveDocumentFolder } from "@/modules/documents/catalog";
import { getDocumentDetailFromDatabase } from "@/modules/documents/detail-read";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function error(status: number, code: string, message: string): Response {
  return Response.json({ error: { code, message } }, {
    status, headers: { "Cache-Control": "private, no-store" },
  });
}

/** Refreshes metadata only; never contacts Nextcloud or waits for a PDF. */
export async function GET(request: Request): Promise<Response> {
  const auth = await requireServerPermission("documents:read");
  if (!auth.ok) return error(auth.status, "FORBIDDEN", "Anda tidak memiliki izin dokumen.");
  const url = new URL(request.url);
  const folderKey = url.searchParams.get("folder") ?? "";
  const fileName = url.searchParams.get("file") ?? "";
  const documentId = url.searchParams.get("document") ?? undefined;
  if (documentId !== undefined && !/^[A-Za-z0-9_-]{1,64}$/.test(documentId)) return error(400, "INVALID_DOCUMENT", "ID dokumen tidak valid.");
  const folder = resolveDocumentFolder(folderKey);
  if (!folder || !fileName || fileName.length > 240 ||
    fileName.includes("/") || fileName.includes("\\") ||
    /[\u0000-\u001f\u007f]/u.test(fileName)) {
    return error(400, "INVALID_DOCUMENT", "Alamat dokumen tidak valid.");
  }
  const category = folder.key === "nda-pks" ? "stakeholder-nda:read"
    : folder.group === "stakeholder" ? "stakeholders:read" : "administration:read";
  const domain = await requireServerPermission(category);
  if (!domain.ok) return error(domain.status, "FORBIDDEN", "Akses kategori dokumen ditolak.");

  let metadataEnabled = false;
  if (process.env.CTIS_DOCUMENT_REGISTRY_ENABLED === "true") {
    const grants = await Promise.all([
      requireServerPermission("administration:manage-master-data"),
      requireServerPermission("stakeholders:read"),
      requireServerPermission("activities:read"),
    ]);
    metadataEnabled = grants.every(grant => grant.ok &&
      grant.actor.id === auth.actor.id);
  }
  if (documentId && !metadataEnabled) return error(403, "FORBIDDEN", "Akses metadata ditolak.");
  try {
    const file = await getDocumentDetailFromDatabase(folderKey, fileName, {
      includeMetadata: metadataEnabled,
      useIndex: process.env.CTIS_DOCUMENT_INDEX_ENABLED === "true",
      ...(documentId ? { expectedDocumentId: documentId } : {}),
    });
    if (!file) return error(404, "NOT_INDEXED",
      "Dokumen belum tercatat di database CTIS. Periksa registrasi atau sinkronisasi indeks.");
    return Response.json({
      data: { file, metadata_enabled: metadataEnabled, source: "postgresql" },
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (caught) {
    console.error("Document profile metadata lookup failed.", {
      errorName: caught instanceof Error ? caught.name : "UnknownError",
    });
    return error(503, "METADATA_UNAVAILABLE",
      "Metadata dokumen dari PostgreSQL belum dapat dibaca.");
  }
}
