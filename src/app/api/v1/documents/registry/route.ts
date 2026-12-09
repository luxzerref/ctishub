import { Prisma } from "@prisma/client";

import { requireServerPermission } from "@/modules/auth/authorization";
import { resolveDocumentFolder } from "@/modules/documents/catalog";
import { NextcloudError } from "@/modules/documents/nextcloud";
import { documentUploadIsSameOrigin } from "@/modules/documents/upload-validation";
import { saveDocumentRegistration } from "@/modules/documents/registry";
import { readRegistryJson, parseRegistryInput, RegistryError } from "@/modules/documents/registry-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function error(status: number, code: string, message: string): Response {
  return Response.json({ error: { code, message } }, {
    status, headers: { "Cache-Control": "private, no-store" },
  });
}

export async function POST(request: Request): Promise<Response> {
  if (process.env.CTIS_DOCUMENT_REGISTRY_ENABLED !== "true") {
    return error(503, "REGISTRY_DISABLED", "Registrasi metadata belum diaktifkan di QA.");
  }
  const basic = await requireServerPermission("documents:read");
  if (!basic.ok) return error(basic.status, "FORBIDDEN", "Akses dokumen ditolak.");
  const manager = await requireServerPermission("administration:manage-master-data");
  if (!manager.ok) return error(manager.status, "FORBIDDEN", "Akses registrasi dokumen ditolak.");
  if (!documentUploadIsSameOrigin(request)) {
    return error(403, "INVALID_ORIGIN", "Permintaan lintas situs ditolak.");
  }
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) {
    return error(415, "INVALID_CONTENT_TYPE", "Gunakan JSON untuk metadata dokumen.");
  }

  try {
    const input = parseRegistryInput(await readRegistryJson(request));
    const folder = resolveDocumentFolder(input.folderKey);
    if (!folder) return error(400, "INVALID_FOLDER", "Kategori tidak dikenali.");
    const required = folder.key === "nda-pks" ? "stakeholder-nda:create"
      : folder.group === "stakeholder" ? "stakeholders:update" : "administration:read";
    const domain = await requireServerPermission(required);
    if (!domain.ok) return error(domain.status, "FORBIDDEN", "Izin mengelola kategori ditolak.");
    for (const permission of ["stakeholders:read", "activities:read"]) {
      const grant = await requireServerPermission(permission);
      if (!grant.ok) return error(grant.status, "FORBIDDEN", "Izin referensi stakeholder/kegiatan diperlukan.");
    }
    const result = await saveDocumentRegistration(input, manager.actor.id);
    return Response.json({ data: result }, {
      status: result.created ? 201 : 200,
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (caught) {
    if (caught instanceof NextcloudError) {
      return error(
        caught.code === "NOT_CONFIGURED" || caught.code === "INVALID_CONFIGURATION" ? 503 : 502,
        caught.code,
        "Nextcloud belum dapat diverifikasi; metadata tidak disimpan.",
      );
    }
    if (caught instanceof RegistryError) {
      const messages: Record<RegistryError["code"], string> = {
        INVALID_INPUT: "Metadata tidak valid. Periksa formulir.",
        INVALID_FOLDER: "Kategori dokumen tidak dikenali.",
        FILE_NOT_FOUND: "File tidak ditemukan pada folder Nextcloud yang dipilih.",
        FILE_CHANGED: "File telah berubah di Nextcloud dan perlu ditinjau.",
        REVISION_CONFLICT: "Metadata sudah diperbarui pengguna lain. Muat ulang daftar sebelum mengedit.",
        REFERENCE_NOT_FOUND: "Stakeholder atau kegiatan yang dipilih tidak ditemukan atau diarsipkan.",
        FILE_ALREADY_REGISTERED: "File telah diregistrasikan pada kategori lain.",
      };
      return error(caught.status, caught.code, messages[caught.code]);
    }
    if (caught instanceof Prisma.PrismaClientKnownRequestError && caught.code === "P2003") {
      return error(409, "NDA_LINK_REQUIRED", "Dokumen masih terhubung ke catatan NDA formal. Ubah referensi dokumen pada form NDA terlebih dahulu.");
    }
    if (caught instanceof Prisma.PrismaClientKnownRequestError && caught.code === "P2002") {
      return error(409, "REVISION_CONFLICT", "Dokumen berubah selama registrasi. Muat ulang daftar file.");
    }
    console.error("Nextcloud document metadata save failed.", {
      errorName: caught instanceof Error ? caught.name : "UnknownError",
    });
    return error(500, "REGISTRY_FAILED", "Metadata belum berhasil disimpan.");
  }
}
