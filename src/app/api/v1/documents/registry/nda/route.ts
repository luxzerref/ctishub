import { Prisma } from "@prisma/client";
import { requireServerPermission, UserPermissionDeniedError } from "@/modules/auth/authorization";
import { documentUploadIsSameOrigin } from "@/modules/documents/upload-validation";
import { NextcloudError } from "@/modules/documents/nextcloud";
import { RegistryError, readRegistryJson } from "@/modules/documents/registry-validation";
import { parseUnifiedNdaInput, saveUnifiedNdaMetadata, unifiedNdaReadPermissions } from "@/modules/documents/nda-metadata";
import { StakeholderDomainMutationError } from "@/modules/stakeholders/domain-mutations";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };
function error(status: number, code: string, message: string) {
  return Response.json({ error: { code, message } }, { status, headers });
}
export async function POST(request: Request) {
  if (process.env.CTIS_DOCUMENT_REGISTRY_ENABLED !== "true") return error(503, "REGISTRY_DISABLED", "Registrasi metadata belum aktif.");
  if (!documentUploadIsSameOrigin(request)) return error(403, "INVALID_ORIGIN", "Permintaan lintas situs ditolak.");
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") return error(415, "INVALID_CONTENT_TYPE", "Gunakan JSON.");
  const auth = await requireServerPermission("documents:read");
  if (!auth.ok) return error(auth.status, "FORBIDDEN", "Akses dokumen ditolak.");
  if (!unifiedNdaReadPermissions.every(grant => auth.actor.permissions.has(grant))) return error(403, "FORBIDDEN", "Izin metadata NDA tidak lengkap.");
  try {
    const input = parseUnifiedNdaInput(await readRegistryJson(request, 32_768));
    if ((input.writeRegistry && !auth.actor.permissions.has("stakeholder-nda:create")) ||
        (input.agreement && !auth.actor.permissions.has(input.agreement.ndaId ? "stakeholder-nda:update" : "stakeholder-nda:create"))) {
      return error(403, "FORBIDDEN", "Izin perubahan metadata NDA tidak tersedia.");
    }
    const result = await saveUnifiedNdaMetadata(input, auth.actor.id);
    return Response.json({ data: result }, { status: result.created ? 201 : 200, headers });
  } catch (caught) {
    if (caught instanceof UserPermissionDeniedError) return error(403, "FORBIDDEN", "Izin berubah. Metadata tidak disimpan.");
    if (caught instanceof NextcloudError) return error(502, caught.code, "Nextcloud belum dapat diverifikasi. Metadata tidak disimpan.");
    if (caught instanceof RegistryError || caught instanceof StakeholderDomainMutationError) {
      const messages: Record<string, string> = {
        INVALID_INPUT: "Periksa isian metadata dan stakeholder.",
        INVALID_FIELD: "Periksa format dan panjang isian metadata NDA.",
        REQUIRED_FIELD: "Isi minimal satu nomor NDA yang diketahui.",
        INVALID_NDA_VALIDITY: "Jenis masa berlaku harus sesuai dengan tanggal berakhir.",
        INVALID_DATE_ORDER: "Tanggal berakhir tidak boleh sebelum tanggal efektif.",
        DUPLICATE_NDA_NUMBER_OR_DOCUMENT: "Nomor atau dokumen telah digunakan oleh catatan NDA lain.",
        NDA_PRIMARY_PROTECTED: "Ganti atau lepaskan pilihan NDA utama sebelum mengubah status Final atau referensi file.",
        NDA_DOCUMENT_NOT_LINKED: "Dokumen tidak terkait stakeholder yang dipilih.",
        NDA_RELATION_CHANGED: "Metadata atau relasi NDA telah berubah. Muat ulang sebelum menyimpan.",
        REVISION_CONFLICT: "Metadata dokumen telah berubah. Muat ulang sebelum menyimpan.",
        FILE_CHANGED: "File telah berubah di Nextcloud. Tinjau versi terlebih dahulu.",
        FILE_NOT_FOUND: "File belum ditemukan di Nextcloud. Periksa sinkronisasi.",
        REFERENCE_NOT_FOUND: "Stakeholder atau kegiatan tidak tersedia atau telah diarsipkan.",
        FILE_ALREADY_REGISTERED: "File telah memiliki registrasi lain.",
        FORBIDDEN: "Izin perubahan metadata tidak tersedia.",
      };
      return error(caught.status, caught.code, messages[caught.code] ?? "Metadata belum disimpan. Periksa isian dan izin.");
    }
    if (caught instanceof Prisma.PrismaClientKnownRequestError) {
      if (caught.code === "P2003") return error(409, "NDA_LINK_REQUIRED", "Relasi stakeholder masih dipakai oleh perjanjian formal; pertahankan relasi tersebut.");
      if (["P2002", "P2034"].includes(caught.code)) return error(409, "REVISION_CONFLICT", "Data duplikat atau perubahan bersamaan. Muat ulang sebelum menyimpan.");
    }
    console.error("Unified NDA metadata save failed.", { errorName: caught instanceof Error ? caught.name : "UnknownError" });
    return error(500, "REGISTRY_FAILED", "Metadata belum berhasil disimpan.");
  }
}
