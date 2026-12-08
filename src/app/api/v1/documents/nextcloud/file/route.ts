import { prisma } from "@/lib/prisma";
import { authorizeDocumentAction } from "@/modules/documents/file-actions-authorization";
import { FileActionError, fetchDocumentBytes } from "@/modules/documents/nextcloud-file-actions";
import { NextcloudError } from "@/modules/documents/nextcloud";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function error(status: number, code: string, message: string): Response {
  return Response.json({ error: { code, message } }, {
    status, headers: { "Cache-Control": "private, no-store" },
  });
}

export async function GET(request: Request): Promise<Response> {
  if (process.env.CTIS_DOCUMENT_REGISTRY_ENABLED !== "true" ||
      process.env.CTIS_NEXTCLOUD_VIEW_ENABLED !== "true") {
    return error(503, "VIEW_DISABLED", "Tampilan dokumen belum diaktifkan pada server.");
  }
  const url = new URL(request.url);
  const folderKey = url.searchParams.get("folder") ?? "";
  const fileName = (url.searchParams.get("file") ?? "").normalize("NFC");
  const documentId = url.searchParams.get("document") ?? undefined;
  if (documentId !== undefined && !/^[A-Za-z0-9_-]{1,64}$/.test(documentId)) return error(400, "INVALID_FILE", "ID dokumen tidak valid.");
  const mode = url.searchParams.get("mode");
  if (mode !== "preview" && mode !== "download") {
    return error(400, "INVALID_MODE", "Mode dokumen tidak valid.");
  }

  const authorization = await authorizeDocumentAction(folderKey, "read");
  if (!authorization.ok) return error(authorization.status, "FORBIDDEN", authorization.message);

  try {
    const { resolveFileActionTarget } = await import("@/modules/documents/nextcloud-file-actions");
    resolveFileActionTarget(folderKey, fileName);

    const registered = await prisma.document.findUnique({
      where: { folderKey_fileName: { folderKey, fileName } },
      select: { id: true, providerFileId: true, providerEtag: true, archivedAt: true, archivePendingAt: true },
    });
    if (registered?.archivedAt || registered?.archivePendingAt || (documentId && registered?.id !== documentId)) {
      return error(409, "STALE_FILE", "Lokasi dokumen sudah berubah. Buka kembali profil dokumen.");
    }

    // Fail closed for binary access when audit is unavailable.
    await prisma.auditLog.create({
      data: {
        actorId: authorization.actorId,
        action: "document.file.access_requested",
        entityType: "nextcloud_document",
        entityId: folderKey,
        details: { folder_key: folderKey, filename: fileName, mode },
      },
    });
    const result = await fetchDocumentBytes({ folderKey, fileName, ...(registered ? {
      expectedIdentity: { fileId: registered.providerFileId, etag: registered.providerEtag },
    } : {}) }, mode);

    await prisma.auditLog.create({
      data: {
        actorId: authorization.actorId,
        action: mode === "preview" ? "document.preview.completed" : "document.download.completed",
        entityType: "nextcloud_document",
        entityId: folderKey,
        details: { folder_key: folderKey, filename: fileName, bytes: result.bytes.byteLength },
      },
    });

    const filenameFallback = result.fileName.replace(/[^A-Za-z0-9_.-]/g, "_").slice(0, 120);
    const disposition = (mode === "preview" ? "inline" : "attachment") +
      '; filename="' + filenameFallback + '"; filename*=UTF-8\'\'' + encodeURIComponent(result.fileName);
    return new Response(new Blob([Uint8Array.from(result.bytes)], { type: result.mime }), {
      status: 200,
      headers: {
        "Content-Type": result.mime,
        "Content-Disposition": disposition,
        "Content-Length": String(result.bytes.byteLength),
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "SAMEORIGIN",
        "Content-Security-Policy": "frame-ancestors 'self'",
        "Cross-Origin-Resource-Policy": "same-origin",
        "Referrer-Policy": "no-referrer",
      },
    });
  } catch (caught) {
    if (caught instanceof FileActionError) {
      const messages: Record<FileActionError["code"], string> = {
        INVALID_FILE: "Nama file tidak valid.",
        NOT_FOUND: "File tidak ditemukan pada kategori ini.",
        STALE_FILE: "File berubah di Nextcloud. Sinkronkan atau tinjau versi/pengganti sebelum membukanya.",
        UNSUPPORTED_PREVIEW: "Pratinjau hanya tersedia untuk PDF. File Office dapat diunduh.",
        FILE_TOO_LARGE: "File melebihi batas baca 25 MB pada tahap ini.",
        AUTH_REJECTED: "Nextcloud menolak akses file.",
        PROVIDER_ERROR: "Nextcloud tidak dapat mengirim file.",
        ARCHIVE_FAILED: "Nextcloud tidak dapat mengarsipkan file.",
      };
      return error(caught.status, caught.code, messages[caught.code]);
    }
    if (caught instanceof NextcloudError) return error(502, caught.code, "Integrasi Nextcloud tidak tersedia.");
    console.error("CTIS Nextcloud file read failed.", {
      errorName: caught instanceof Error ? caught.name : "UnknownError",
    });
    return error(503, "FILE_UNAVAILABLE", "Akses file tidak dapat diselesaikan.");
  }
}
