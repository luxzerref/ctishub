import { randomUUID } from "node:crypto";

import { prisma } from "@/lib/prisma";
import { requireServerPermission } from "@/modules/auth/authorization";
import { resolveDocumentFolder } from "@/modules/documents/catalog";
import { NextcloudError } from "@/modules/documents/nextcloud";
import { uploadDocumentToNextcloud, UploadProviderError } from "@/modules/documents/nextcloud-upload";
import {
  documentUploadIsSameOrigin,
  DocumentUploadValidationError,
  readDocumentUploadBytes,
  validateDocumentBytes,
  validateDocumentFileName,
} from "@/modules/documents/upload-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function error(status: number, code: string, message: string): Response {
  return Response.json({ error: { code, message } }, {
    status, headers: { "Cache-Control": "private, no-store" },
  });
}

function classifyError(caught: unknown): Response {
  if (caught instanceof DocumentUploadValidationError) {
    const messages: Record<DocumentUploadValidationError["code"], string> = {
      FILE_REQUIRED: "Pilih satu file untuk diunggah.",
      FILE_TOO_LARGE: "Ukuran maksimal file adalah 20 MB.",
      INVALID_FILE_NAME: "Nama file tidak valid. Ubah nama file terlebih dahulu.",
      UNSUPPORTED_FILE: "Hanya PDF, DOCX, XLSX, atau PPTX yang valid.",
    };
    return error(caught.status, caught.code, messages[caught.code]);
  }
  if (caught instanceof UploadProviderError) {
    const messages: Record<UploadProviderError["code"], string> = {
      FILE_EXISTS: "Nama file tersebut sudah ada dalam folder. Ubah nama file agar tidak menimpa arsip.",
      AUTH_REJECTED: "Akun integrasi tidak memiliki izin menulis di Nextcloud.",
      FOLDER_NOT_FOUND: "Folder tujuan tidak ditemukan.",
      STORAGE_FULL: "Ruang penyimpanan Nextcloud tidak cukup.",
      FILE_TOO_LARGE: "Nextcloud menolak ukuran file tersebut.",
      PROVIDER_ERROR: "Nextcloud gagal menyimpan file. Periksa koneksi atau batas server.",
    };
    const codes: Record<UploadProviderError["code"], number> = {
      FILE_EXISTS: 409, AUTH_REJECTED: 502, FOLDER_NOT_FOUND: 502,
      STORAGE_FULL: 507, FILE_TOO_LARGE: 413, PROVIDER_ERROR: 502,
    };
    return error(codes[caught.code], caught.code, messages[caught.code]);
  }
  if (caught instanceof NextcloudError) {
    return error(503, caught.code, "Koneksi Nextcloud belum siap untuk upload.");
  }
  return error(500, "UPLOAD_FAILED", "Upload belum berhasil diselesaikan.");
}

export async function POST(request: Request): Promise<Response> {
  if (process.env.CTIS_NEXTCLOUD_UPLOAD_ENABLED !== "true") {
    return error(503, "UPLOAD_DISABLED", "Upload belum diaktifkan pada server QA.");
  }
  const readAuth = await requireServerPermission("documents:read");
  if (!readAuth.ok) return error(readAuth.status, "FORBIDDEN", "Izin dokumen diperlukan.");
  // Upload restricted to content administrators, not everyone with read access.
  const uploadAuth = await requireServerPermission("administration:manage-master-data");
  if (!uploadAuth.ok) return error(uploadAuth.status, "FORBIDDEN", "Izin pengelolaan diperlukan.");

  const folderKey = new URL(request.url).searchParams.get("folder") ?? "";
  const folder = resolveDocumentFolder(folderKey);
  if (!folder) return error(400, "INVALID_FOLDER", "Jenis dokumen tidak dikenal.");

  const categoryWritePermission = folder.key === "nda-pks"
    ? "stakeholder-nda:create"
    : folder.group === "stakeholder" ? "stakeholders:update" : "administration:read";
  const domainAuth = await requireServerPermission(categoryWritePermission);
  if (!domainAuth.ok) return error(domainAuth.status, "FORBIDDEN", "Izin menulis kategori ditolak.");

  if (!documentUploadIsSameOrigin(request)) {
    return error(403, "INVALID_ORIGIN", "Upload lintas situs tidak diizinkan.");
  }

  // Opt-in contextual upload: only an explicitly selected, active stakeholder
  // may receive the document link. Never infer stakeholder from the filename.
  const stakeholderId = request.headers.get("x-ctis-stakeholder-id");
  if (stakeholderId !== null) {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(stakeholderId) || folder.group !== "stakeholder") {
      return error(400, "INVALID_STAKEHOLDER", "Tujuan stakeholder atau kategori tidak valid.");
    }
    if (process.env.CTIS_DOCUMENT_REGISTRY_ENABLED !== "true") {
      return error(503, "REGISTRY_DISABLED", "Pengaitan otomatis memerlukan registrasi dokumen aktif.");
    }
    for (const permission of ["stakeholders:read", "activities:read"]) {
      const grant = await requireServerPermission(permission);
      if (!grant.ok || grant.actor.id !== uploadAuth.actor.id) {
        return error(403, "FORBIDDEN", "Akses pengaitan stakeholder ditolak.");
      }
    }
    const target = await prisma.stakeholder.findFirst({
      where: { id: stakeholderId, archivedAt: null }, select: { id: true },
    });
    if (!target) return error(404, "STAKEHOLDER_NOT_FOUND", "Stakeholder tujuan tidak tersedia.");
  }

  const encodedFilename = request.headers.get("x-ctis-filename");
  if (!encodedFilename || encodedFilename.length > 800) {
    return error(400, "INVALID_FILE_NAME", "Nama file tidak diberikan.");
  }

  let filename: string;
  try { filename = decodeURIComponent(encodedFilename); }
  catch { return error(400, "INVALID_FILE_NAME", "Nama file tidak valid."); }

  const uploadId = randomUUID();
  try {
    const validated = validateDocumentFileName(filename);
    // Deliberately disallow MIME mismatches, not just extension checks.
    const incomingMime = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    if (incomingMime !== validated.mimeType && incomingMime !== "application/octet-stream") {
      throw new DocumentUploadValidationError("UNSUPPORTED_FILE", 415);
    }
    const bytes = await readDocumentUploadBytes(request);
    validateDocumentBytes(bytes, validated.extension);

    // Fail closed if the required DB audit preflight cannot be written.
    await prisma.auditLog.create({
      data: {
        actorId: uploadAuth.actor.id,
        action: "document.upload.requested",
        entityType: "nextcloud_document",
        entityId: uploadId,
        message: "New Nextcloud document upload initiated.",
        details: { folder_key: folder.key, filename: validated.filename, bytes: bytes.byteLength },
      },
    });

    let uploaded: { filename: string; size: number };
    try {
      uploaded = await uploadDocumentToNextcloud(folder.key, validated.filename, bytes);
    } catch (caught) {
      await prisma.auditLog.create({
        data: {
          actorId: uploadAuth.actor.id,
          action: "document.upload.failed",
          entityType: "nextcloud_document",
          entityId: uploadId,
          details: {
            folder_key: folder.key, filename: validated.filename,
            failure_code: caught instanceof UploadProviderError ? caught.code : "PROVIDER_ERROR",
          },
        },
      }).catch(() => {});
      throw caught;
    }

    let auditWarning = false;
    let registryWarning = false;
    let indexWarning = false;
    let linked = false;
    let identityWarning = false;
    if (process.env.CTIS_DOCUMENT_INDEX_ENABLED === "true") {
      try {
        const { recordUploadedIndexFile } = await import("@/modules/documents/index");
        await recordUploadedIndexFile(folder.key, uploaded.filename, uploaded.size);
      } catch (caught) {
        // The PUT already succeeded: never retry/overwrite the remote file.
        indexWarning = true;
        console.error("Nextcloud upload succeeded, document index needs review.", {
          errorName: caught instanceof Error ? caught.name : "UnknownError",
        });
      }
    }
    if (process.env.CTIS_DOCUMENT_REGISTRY_ENABLED === "true") {
      try {
        if (stakeholderId) {
          const { registerStakeholderDocumentUpload } = await import("@/modules/documents/registry");
          const result = await registerStakeholderDocumentUpload(
            folder.key, uploaded.filename, uploaded.size, stakeholderId, uploadAuth.actor.id,
          );
          linked = result.linked;
          identityWarning = !result.identityRecorded;
        } else {
          const { registerUploadedFile } = await import("@/modules/documents/registry");
          await registerUploadedFile(folder.key, uploaded.filename, uploadAuth.actor.id);
        }
      } catch (caught) {
        // File already exists in Nextcloud, do not roll it back or retry PUT.
        console.error("Nextcloud file saved, but metadata registration needs review.", {
          errorName: caught instanceof Error ? caught.name : "UnknownError",
        });
        registryWarning = true;
      }
    }

    try {
      await prisma.auditLog.create({
        data: {
          actorId: uploadAuth.actor.id,
          action: "document.upload.completed",
          entityType: "nextcloud_document",
          entityId: uploadId,
          message: "Document created in Nextcloud.",
          details: { folder_key: folder.key, filename: uploaded.filename, bytes: uploaded.size },
        },
      });
    } catch (caught) {
      // The remote file now exists; returning a failure would prompt a
      // duplicate retry. Report success with an explicit audit warning.
      console.error("Nextcloud upload audit completion failed.", {
        errorName: caught instanceof Error ? caught.name : "UnknownError",
      });
      auditWarning = true;
    }
    return Response.json({
      data: { filename: uploaded.filename, folder: folder.key, size: uploaded.size, linked },
      ...(stakeholderId && !linked ? {
        warning: "File sudah tersimpan di Nextcloud, tetapi belum berhasil dikaitkan ke stakeholder. Jangan upload ulang; periksa metadata di Pusat Dokumen.",
      } : identityWarning ? {
        warning: "File sudah dikaitkan ke stakeholder, tetapi File ID/ETag belum tercatat. Perlu pemeriksaan manual; sinkronisasi indeks saja belum membuktikan identitas awal.",
      } : auditWarning || registryWarning || indexWarning ? {
        warning: "File tersimpan di Nextcloud; registrasi metadata, indeks atau audit perlu diperiksa.",
      } : {}),
    }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (caught) {
    if (!(caught instanceof DocumentUploadValidationError) &&
        !(caught instanceof UploadProviderError) &&
        !(caught instanceof NextcloudError)) {
      console.error("Document upload failed.", {
        errorName: caught instanceof Error ? caught.name : "UnknownError",
      });
    }
    return classifyError(caught);
  }
}
