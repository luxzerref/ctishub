import { Prisma } from "@prisma/client";

import { authorizeDocumentAction } from "@/modules/documents/file-actions-authorization";
import { documentUploadIsSameOrigin } from "@/modules/documents/upload-validation";
import { readRegistryJson, RegistryError } from "@/modules/documents/registry-validation";
import {
  ArchiveConflictError, cancelDocumentArchive, completeDocumentArchive,
  reserveDocumentArchive,
} from "@/modules/documents/document-archive";
import {
  assertUnchangedFile, FileActionError, findRemoteDocument,
  moveDocumentIntoArchive, resolveFileActionTarget,
} from "@/modules/documents/nextcloud-file-actions";
import { NextcloudError } from "@/modules/documents/nextcloud";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function error(status: number, code: string, message: string): Response {
  return Response.json({ error: { code, message } }, {
    status, headers: { "Cache-Control": "private, no-store" },
  });
}

type ArchiveInput = {
  folderKey: string;
  fileName: string;
  fileId: string;
  etag: string;
  revision: number | null;
};

function parseArchiveInput(json: unknown): ArchiveInput {
  if (!json || typeof json !== "object" || Array.isArray(json)) throw new FileActionError(400, "INVALID_FILE");
  const o = json as Record<string, unknown>;
  const expected = ["folder_key", "file_name", "file_id", "etag", "expected_revision", "confirm"];
  if (Object.keys(o).some(k => !expected.includes(k)) || o.confirm !== "HAPUS" ||
      typeof o.folder_key !== "string" || typeof o.file_name !== "string" ||
      typeof o.file_id !== "string" || typeof o.etag !== "string" ||
      !Object.prototype.hasOwnProperty.call(o, "expected_revision") ||
      (o.expected_revision !== null && (
        !Number.isSafeInteger(o.expected_revision) ||
        (o.expected_revision as number) < 1
      )) ||
      o.file_id.length > 120 || !/^\d+$/.test(o.file_id) ||
      o.etag.length > 200 || !/^"[^"\r\n]+"$/.test(o.etag)) {
    throw new FileActionError(400, "INVALID_FILE");
  }
  return {
    folderKey: o.folder_key, fileName: o.file_name,
    fileId: o.file_id, etag: o.etag,
    revision: o.expected_revision as number | null,
  };
}

export async function POST(request: Request): Promise<Response> {
  if (process.env.CTIS_DOCUMENT_REGISTRY_ENABLED !== "true" ||
      process.env.CTIS_NEXTCLOUD_ARCHIVE_ENABLED !== "true") {
    return error(503, "ARCHIVE_DISABLED", "Pengarsipan belum diaktifkan pada server QA.");
  }
  if (!documentUploadIsSameOrigin(request)) {
    return error(403, "INVALID_ORIGIN", "Permintaan lintas situs ditolak.");
  }
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) {
    return error(415, "INVALID_CONTENT_TYPE", "Gunakan JSON untuk pengarsipan.");
  }

  try {
    const input = parseArchiveInput(await readRegistryJson(request));
    resolveFileActionTarget(input.folderKey, input.fileName);

    const authorization = await authorizeDocumentAction(input.folderKey, "archive");
    if (!authorization.ok) return error(authorization.status, "FORBIDDEN", authorization.message);

    // External identity must match what the operator saw in the file table.
    const remote = await findRemoteDocument(input.folderKey, input.fileName);
    assertUnchangedFile(remote.file, { fileId: input.fileId, etag: input.etag });

    const reservation = await reserveDocumentArchive({
      ...input,
      sizeBytes: remote.file.size,
      mimeType: remote.file.mimeType,
    }, authorization.actorId);
    let archiveName: string;
    try {
      const result = await moveDocumentIntoArchive({
        folderKey: input.folderKey, fileName: input.fileName,
        expectedFileId: input.fileId, expectedEtag: input.etag,
      });
      archiveName = result.archiveName;
    } catch (caught) {
      // A timeout during MOVE may occur after the provider completed it.
      // Keep the reservation so an administrator reviews both locations.
      if (caught instanceof FileActionError && caught.code === "PROVIDER_ERROR") {
        console.error("Ambiguous Nextcloud MOVE result; archive reservation retained.", {
          documentId: reservation.id,
        });
        return error(502, "ARCHIVE_REVIEW_REQUIRED",
          "Hasil pemindahan belum pasti. Jangan ulangi Hapus; periksa Arsip Terhapus dan audit.");
      }
      try {
        await cancelDocumentArchive(reservation, authorization.actorId,
          caught instanceof FileActionError ? caught.code : "PROVIDER_ERROR");
      } catch (rollback) {
        console.error("Archive reservation recovery failed.", {
          errorName: rollback instanceof Error ? rollback.name : "UnknownError",
          documentId: reservation.id,
        });
        return error(502, "ARCHIVE_REVIEW_REQUIRED",
          "Pemindahan tidak dikonfirmasi. Reservasi metadata perlu diperiksa petugas.");
      }
      throw caught;
    }

    try {
      await completeDocumentArchive(reservation, archiveName, authorization.actorId);
      return Response.json({
        data: { archived: true, recoveryFolder: "Arsip Terhapus" },
      }, { status: 200, headers: { "Cache-Control": "private, no-store" } });
    } catch (caught) {
      // Remote MOVE has already succeeded: never auto-retry or auto-delete.
      console.error("Nextcloud file moved, DB archive finalization requires review.", {
        documentId: reservation.id,
        errorName: caught instanceof Error ? caught.name : "UnknownError",
      });
      return Response.json({
        data: { archived: true, recoveryFolder: "Arsip Terhapus" },
        warning: "File telah dipindahkan, tetapi status database perlu diperiksa administrator.",
      }, { status: 200, headers: { "Cache-Control": "private, no-store" } });
    }
  } catch (caught) {
    if (caught instanceof RegistryError) {
      return error(caught.status, caught.code, "Data permintaan pengarsipan tidak valid.");
    }
    if (caught instanceof ArchiveConflictError) {
      const message: Record<ArchiveConflictError["code"], string> = {
        NOT_REGISTERED: "Dokumen tidak ditemukan dalam registrasi CTIS.",
        DOCUMENT_LINKED: "File masih terkait stakeholder/kegiatan. Lepaskan relasi dahulu.",
        ARCHIVE_CONFLICT: "Dokumen sedang diubah atau sudah diarsipkan. Muat ulang daftar.",
        STALE_FILE: "Identitas file telah berubah. Periksa file sebelum menghapus.",
        FILE_ALREADY_REGISTERED: "File ini sudah memiliki metadata di lokasi lain. Perbaiki tautan dulu.",
      };
      return error(caught.code === "NOT_REGISTERED" ? 404 : 409, caught.code, message[caught.code]);
    }
    if (caught instanceof FileActionError) {
      const messages: Record<FileActionError["code"], string> = {
        INVALID_FILE: "Data file atau konfirmasi HAPUS tidak valid.",
        NOT_FOUND: "File tidak ditemukan.",
        STALE_FILE: "File berubah di Nextcloud. Muat ulang sebelum menghapus.",
        UNSUPPORTED_PREVIEW: "Jenis file tidak didukung.",
        FILE_TOO_LARGE: "File terlalu besar.",
        AUTH_REJECTED: "Akun Nextcloud tidak memiliki izin memindahkan file.",
        PROVIDER_ERROR: "Nextcloud belum dapat dihubungi.",
        ARCHIVE_FAILED: "File gagal dipindahkan ke Arsip Terhapus.",
      };
      return error(caught.status, caught.code, messages[caught.code]);
    }
    if (caught instanceof NextcloudError) return error(502, caught.code, "Koneksi Nextcloud gagal.");
    if (caught instanceof Prisma.PrismaClientKnownRequestError && caught.code === "P2002") {
      return error(409, "ARCHIVE_CONFLICT", "Dokumen berubah selama pengarsipan.");
    }
    console.error("Document archive rejected.", {
      errorName: caught instanceof Error ? caught.name : "UnknownError",
    });
    return error(503, "ARCHIVE_UNAVAILABLE", "Pengarsipan gagal diproses.");
  }
}
