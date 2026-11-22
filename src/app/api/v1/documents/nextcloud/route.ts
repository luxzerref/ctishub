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
    const files = await listDocumentsFromNextcloud(key);
    return Response.json({ data: { files, folder } }, {
      headers: { "Cache-Control": "private, no-store" },
    });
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
