import { Prisma } from "@prisma/client";
import { requireServerPermission, UserPermissionDeniedError } from "@/modules/auth/authorization";
import { FileActionError } from "@/modules/documents/nextcloud-file-actions";
import { NextcloudError } from "@/modules/documents/nextcloud";
import { readRegistryJson, RegistryError } from "@/modules/documents/registry-validation";
import { documentUploadIsSameOrigin } from "@/modules/documents/upload-validation";
import {
  AttachDocumentError, attachStakeholderDocument, listStakeholderDocumentCandidates,
  parseAttachDocument, stakeholderDocumentLinkPermissions,
} from "@/modules/documents/stakeholder-document-picker";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };
type Context = { params: Promise<{ id: string }> };
function error(status: number, code: string, message: string) {
  return Response.json({ error: { code, message } }, { status, headers });
}
function handle(caught: unknown) {
  if (caught instanceof AttachDocumentError) return error(caught.status, caught.code, caught.message);
  if (caught instanceof UserPermissionDeniedError) return error(403, "FORBIDDEN", "Izin pengaitan sudah berubah.");
  if (caught instanceof RegistryError) return error(caught.status, caught.code, "Permintaan tidak valid.");
  if (caught instanceof FileActionError) return error(caught.status, caught.code,
    caught.code === "NOT_FOUND" ? "File tidak ditemukan. Sinkronkan atau perbaiki tautan di Pusat Dokumen." : "Identitas file belum dapat diperiksa.");
  if (caught instanceof NextcloudError) return error(502, caught.code, "Nextcloud tidak tersedia; tidak ada relasi baru.");
  if (caught instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2034"].includes(caught.code)) {
    return error(409, "CANDIDATE_CHANGED", "Data berubah. Muat ulang pilihan dokumen.");
  }
  console.error("Stakeholder document attach failed.", { errorName: caught instanceof Error ? caught.name : "UnknownError" });
  return error(503, "ATTACH_FAILED", "Pengaitan dokumen belum dapat diselesaikan.");
}
function enabled() { return process.env.CTIS_DOCUMENT_REGISTRY_ENABLED === "true"; }

export async function GET(request: Request, context: Context) {
  if (!enabled()) return error(503, "REGISTRY_DISABLED", "Registrasi dokumen belum aktif.");
  const { id } = await context.params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return error(404, "NOT_FOUND", "Stakeholder tidak ditemukan.");
  const auth = await requireServerPermission("documents:read");
  if (!auth.ok) return error(auth.status, "FORBIDDEN", "Akses Pusat Dokumen ditolak.");
  const folderKey = new URL(request.url).searchParams.get("folder") ?? "";
  try {
    if (!stakeholderDocumentLinkPermissions(folderKey).every(permission => auth.actor.permissions.has(permission))) {
      return error(403, "FORBIDDEN", "Izin membaca dan mengaitkan kategori tidak tersedia.");
    }
    return Response.json({ data: await listStakeholderDocumentCandidates(id, folderKey) }, { headers });
  } catch (caught) { return handle(caught); }
}
export async function POST(request: Request, context: Context) {
  if (!enabled()) return error(503, "REGISTRY_DISABLED", "Registrasi dokumen belum aktif.");
  if (!documentUploadIsSameOrigin(request)) return error(403, "INVALID_ORIGIN", "Permintaan lintas situs ditolak.");
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return error(415, "INVALID_CONTENT_TYPE", "Gunakan JSON.");
  }
  const { id } = await context.params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return error(404, "NOT_FOUND", "Stakeholder tidak ditemukan.");
  const auth = await requireServerPermission("documents:read");
  if (!auth.ok) return error(auth.status, "FORBIDDEN", "Akses Pusat Dokumen ditolak.");
  try {
    const input = parseAttachDocument(await readRegistryJson(request));
    if (!stakeholderDocumentLinkPermissions(input.folderKey).every(permission => auth.actor.permissions.has(permission))) {
      return error(403, "FORBIDDEN", "Izin membaca dan mengaitkan kategori tidak tersedia.");
    }
    return Response.json({ data: await attachStakeholderDocument(id, input, auth.actor.id) }, { headers });
  } catch (caught) { return handle(caught); }
}
