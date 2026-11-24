import { requireServerPermission } from "@/modules/auth/authorization";
import { resolveDocumentFolder } from "@/modules/documents/catalog";
import { listDocumentsFromNextcloud, NextcloudError } from "@/modules/documents/nextcloud";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function error(status: number, code: string, message: string): Response {
  return Response.json({ error: { code, message } }, {
    status, headers: { "Cache-Control": "private, no-store" },
  });
}

export async function GET(request: Request): Promise<Response> {
  const auth = await requireServerPermission("documents:read");
  if (!auth.ok) return error(auth.status, "FORBIDDEN", "Anda tidak memiliki izin membaca dokumen.");
  const key = new URL(request.url).searchParams.get("folder") ?? "nda-pks";
  const folder = resolveDocumentFolder(key);
  if (!folder) return error(400, "INVALID_FOLDER", "Jenis dokumen tidak dikenal.");

  // Restrictive interim policy until record-level document ACL is implemented.
  const required = folder.key === "nda-pks"
    ? "stakeholder-nda:read"
    : folder.group === "stakeholder" ? "stakeholders:read" : "administration:read";
  const domainAuth = await requireServerPermission(required);
  if (!domainAuth.ok) return error(domainAuth.status, "FORBIDDEN", "Anda tidak memiliki izin untuk kategori ini.");

  try {
    // Registry contains cross-module relationship names. Until record-level
    // ACLs exist, keep those names visible only to authorized admins.
    const registryRequested = process.env.CTIS_DOCUMENT_REGISTRY_ENABLED === "true";
    let metadataEnabled = false;
    if (registryRequested) {
      const manager = await requireServerPermission("administration:manage-master-data");
      const stakeholderAccess = await requireServerPermission("stakeholders:read");
      const activityAccess = await requireServerPermission("activities:read");
      metadataEnabled = manager.ok && stakeholderAccess.ok && activityAccess.ok;
    }
    if (registryRequested && process.env.CTIS_DOCUMENT_INDEX_ENABLED === "true") {
      // Read PostgreSQL ONLY: slow/failed WebDAV sync cannot block this endpoint.
      const { listIndexedDocuments } = await import("@/modules/documents/index");
      const snapshot = await listIndexedDocuments(key, metadataEnabled);
      return Response.json({ data: {
        files: snapshot.files, folder, metadata_enabled: snapshot.metadata_enabled,
        source: "postgresql_index",
        index: {
          status: snapshot.status,
          last_synced_at: snapshot.last_synced_at,
          last_error_code: snapshot.last_error_code,
        },
      } }, { headers: { "Cache-Control": "private, no-store" } });
    }
    const files = metadataEnabled
      ? await (await import("@/modules/documents/registry")).listManagedDocuments(key)
      : await listDocumentsFromNextcloud(key);
    return Response.json({ data: { files, folder, metadata_enabled: metadataEnabled,
      source: "nextcloud_live" } }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (caught) {
    if (caught instanceof NextcloudError) {
      const message: Record<NextcloudError["code"], string> = {
        NOT_CONFIGURED: "Integrasi Nextcloud belum dikonfigurasi di server QA.",
        INVALID_CONFIGURATION: "Konfigurasi Nextcloud di server tidak valid.",
        AUTH_REJECTED: "Autentikasi integrasi Nextcloud ditolak.",
        FOLDER_NOT_FOUND: "Folder Nextcloud belum ditemukan.",
        PROVIDER_ERROR: "Nextcloud tidak dapat dihubungi. Coba kembali.",
      };
      return error(caught.code === "NOT_CONFIGURED" || caught.code === "INVALID_CONFIGURATION" ? 503 : 502,
        caught.code, message[caught.code]);
    }
    console.error("Document browse failed.", { errorName: caught instanceof Error ? caught.name : "UnknownError" });
    return error(502, "PROVIDER_ERROR", "Daftar file tidak dapat dimuat.");
  }
}
