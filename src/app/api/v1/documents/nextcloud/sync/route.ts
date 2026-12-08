import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { requireServerPermission } from "@/modules/auth/authorization";
import { resolveDocumentFolder } from "@/modules/documents/catalog";
import { NextcloudError } from "@/modules/documents/nextcloud";
import { DocumentIndexError, synchronizeDocumentFolder } from "@/modules/documents/index";
import { documentUploadIsSameOrigin } from "@/modules/documents/upload-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function error(status: number, code: string, message: string): Response {
  return Response.json({ error: { code, message } }, {
    status, headers: { "Cache-Control": "private, no-store" },
  });
}

/** Explicit admin-triggered WebDAV synchronization, NEVER part of file listing. */
export async function POST(request: Request): Promise<Response> {
  if (process.env.CTIS_DOCUMENT_INDEX_ENABLED !== "true" ||
      process.env.CTIS_DOCUMENT_REGISTRY_ENABLED !== "true") {
    return error(503, "INDEX_DISABLED", "Indeks dokumen belum diaktifkan.");
  }
  if (!documentUploadIsSameOrigin(request)) {
    return error(403, "INVALID_ORIGIN", "Permintaan lintas situs ditolak.");
  }
  const folderKey = new URL(request.url).searchParams.get("folder") ?? "";
  const folder = resolveDocumentFolder(folderKey);
  if (!folder) return error(400, "INVALID_FOLDER", "Kategori dokumen tidak valid.");

  for (const permission of [
    "documents:read", "administration:manage-master-data",
    folder.key === "nda-pks" ? "stakeholder-nda:read"
      : folder.group === "stakeholder" ? "stakeholders:read" : "administration:read",
  ]) {
    const auth = await requireServerPermission(permission);
    if (!auth.ok) return error(auth.status, "FORBIDDEN", "Akses sinkronisasi dokumen ditolak.");
  }
  const manager = await requireServerPermission("administration:manage-master-data");
  if (!manager.ok) return error(manager.status, "FORBIDDEN", "Izin pengelolaan diperlukan.");
  try {
    // Fail closed on audit preflight; only fixed catalogue folder keys allowed.
    await prisma.auditLog.create({
      data: {
        actorId: manager.actor.id,
        action: "document.index.sync.requested",
        entityType: "document_folder",
        entityId: folderKey,
        details: { folder_key: folderKey, source: "admin_manual" },
      },
    });
    const writePermission = folder.key === "nda-pks" ? "stakeholder-nda:create"
      : folder.group === "stakeholder" ? "stakeholders:update" : "administration:read";
    const canReconcile = process.env.CTIS_DOCUMENT_RELINK_ENABLED === "true" &&
      [writePermission, "stakeholders:read", "activities:read"].every(permission => manager.actor.permissions.has(permission));
    const result = canReconcile
      ? await synchronizeDocumentFolder(folderKey, manager.actor.id, undefined, true)
      : await synchronizeDocumentFolder(folderKey, manager.actor.id);
    return Response.json({
      data: { ...result, folder: folderKey },
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (caught) {
    if (caught instanceof DocumentIndexError) {
      if (caught.code === "INCOMPLETE_LISTING") {
        return error(409, caught.code,
          "Daftar Nextcloud mencapai batas 500 file; indeks lama dipertahankan agar tidak keliru menandai file hilang.");
      }
      return error(503, caught.code, "Indeks dokumen tidak dapat diperbarui.");
    }
    if (caught instanceof NextcloudError) {
      const status = caught.code === "NOT_CONFIGURED" ||
        caught.code === "INVALID_CONFIGURATION" ? 503 : 502;
      return error(status, caught.code,
        "Nextcloud gagal disinkronkan; daftar indeks PostgreSQL tetap tersedia.");
    }
    if (caught instanceof Prisma.PrismaClientKnownRequestError &&
        (caught.code === "P2034" || caught.code === "P2002")) {
      return error(409, "SYNC_CONFLICT", "Sinkronisasi lain sedang memperbarui folder; coba lagi.");
    }
    console.error("Document index sync failed.", {
      errorName: caught instanceof Error ? caught.name : "UnknownError",
    });
    return error(503, "SYNC_FAILED", "Sinkronisasi gagal. Indeks sebelumnya tetap tersedia.");
  }
}
