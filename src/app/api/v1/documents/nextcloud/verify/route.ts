import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { requireServerPermission } from "@/modules/auth/authorization";
import { authorizeDocumentAction } from "@/modules/documents/file-actions-authorization";
import { FileActionError, resolveFileActionTarget } from "@/modules/documents/nextcloud-file-actions";
import { NextcloudError } from "@/modules/documents/nextcloud";
import { readRegistryJson, RegistryError } from "@/modules/documents/registry-validation";
import { documentUploadIsSameOrigin } from "@/modules/documents/upload-validation";
import {
  DocumentVerifyError, verifyRegisteredDocumentFile,
  type DocumentVerifyTarget,
} from "@/modules/documents/verify-file";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function error(status: number, code: string, message: string): Response {
  return Response.json({ error: { code, message } }, {
    status, headers: { "Cache-Control": "private, no-store" },
  });
}

function input(value: unknown): DocumentVerifyTarget {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new FileActionError(400, "INVALID_FILE");
  }
  const o = value as Record<string, unknown>;
  const allowed = ["folder_key", "file_name", "document_id", "expected_revision"];
  if (Object.keys(o).some(key => !allowed.includes(key)) ||
      typeof o.folder_key !== "string" || typeof o.file_name !== "string" ||
      typeof o.document_id !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(o.document_id) ||
      !Number.isSafeInteger(o.expected_revision) || (o.expected_revision as number) < 1) {
    throw new FileActionError(400, "INVALID_FILE");
  }
  resolveFileActionTarget(o.folder_key, o.file_name);
  return {
    folderKey: o.folder_key,
    fileName: o.file_name,
    documentId: o.document_id,
    expectedRevision: o.expected_revision as number,
  };
}

/** Explicit, audited identity check for ONE file; no writes to Nextcloud. */
export async function POST(request: Request): Promise<Response> {
  if (process.env.CTIS_DOCUMENT_INDEX_ENABLED !== "true" ||
      process.env.CTIS_DOCUMENT_REGISTRY_ENABLED !== "true") {
    return error(503, "INDEX_DISABLED", "Indeks dokumen belum diaktifkan pada server QA.");
  }
  if (!documentUploadIsSameOrigin(request)) {
    return error(403, "INVALID_ORIGIN", "Permintaan lintas situs ditolak.");
  }
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) {
    return error(415, "INVALID_CONTENT_TYPE", "Gunakan JSON untuk memverifikasi file.");
  }
  try {
    const target = input(await readRegistryJson(request));
    const authorized = await authorizeDocumentAction(target.folderKey, "read");
    if (!authorized.ok) {
      return error(authorized.status, "FORBIDDEN", authorized.message);
    }
    for (const permission of ["stakeholders:read", "activities:read"]) {
      const grant = await requireServerPermission(permission);
      if (!grant.ok || grant.actor.id !== authorized.actorId) {
        return error(grant.ok ? 403 : grant.status, "FORBIDDEN", "Izin metadata dokumen tidak tersedia.");
      }
    }
    // Preflight audit is mandatory: no external provider lookup when audit
    // storage is unavailable.
    await prisma.auditLog.create({
      data: {
        actorId: authorized.actorId,
        action: "document.index.single_file_verify_requested",
        entityType: "document",
        entityId: target.documentId,
        details: {
          folder_key: target.folderKey, file_name: target.fileName,
          expected_revision: target.expectedRevision,
        },
      },
    });
    const result = await verifyRegisteredDocumentFile(target, authorized.actorId);
    return Response.json({ data: result }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (caught) {
    if (caught instanceof RegistryError) {
      return error(caught.status, caught.code, "Data verifikasi tidak valid.");
    }
    if (caught instanceof DocumentVerifyError) {
      const messages: Record<DocumentVerifyError["code"], string> = {
        NOT_REGISTERED: "Catatan dokumen tidak ditemukan atau sedang diarsipkan.",
        IDENTITY_UNAVAILABLE: "File ID/ETag lama belum tersedia; identitas tidak boleh ditebak dari nama file.",
        IDENTITY_CHANGED: "Identitas atau isi file di Nextcloud berbeda. Perlu peninjauan, bukan verifikasi otomatis.",
        REVISION_CONFLICT: "Metadata sudah berubah. Muat ulang detail sebelum memverifikasi.",
      };
      return error(caught.code === "NOT_REGISTERED" ? 404 : 409, caught.code, messages[caught.code]);
    }
    if (caught instanceof FileActionError) {
      return error(caught.status, caught.code, caught.code === "NOT_FOUND"
        ? "File tidak ditemukan pada lokasi Nextcloud yang tercatat."
        : caught.code === "INVALID_FILE"
          ? "Alamat file tidak valid."
          : "Verifikasi file gagal karena Nextcloud belum merespons dengan benar.");
    }
    if (caught instanceof NextcloudError) {
      return error(502, caught.code, "Nextcloud tidak dapat diperiksa saat ini.");
    }
    if (caught instanceof Prisma.PrismaClientKnownRequestError &&
        (caught.code === "P2034" || caught.code === "P2002")) {
      return error(409, "VERIFY_CONFLICT", "Indeks berubah saat verifikasi. Coba ulang setelah muat ulang.");
    }
    console.error("Single-file document verification failed.", {
      errorName: caught instanceof Error ? caught.name : "UnknownError",
    });
    return error(503, "VERIFY_UNAVAILABLE", "Verifikasi dokumen gagal diproses.");
  }
}
