import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { requireServerPermission } from "@/modules/auth/authorization";
import { documentUploadIsSameOrigin } from "@/modules/documents/upload-validation";
import { documentGroups, resolveDocumentFolder } from "@/modules/documents/catalog";
import { NextcloudError } from "@/modules/documents/nextcloud";
import { readRegistryJson, RegistryError } from "@/modules/documents/registry-validation";
import {
  DocumentRelinkError, findDocumentRelinkCandidates, parseRelinkInput, relinkDocument,
} from "@/modules/documents/relink";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function error(status: number, code: string, message: string): Response {
  return Response.json({ error: { code, message } }, {
    status, headers: { "Cache-Control": "private, no-store" },
  });
}

function enabled(): boolean {
  return process.env.CTIS_DOCUMENT_REGISTRY_ENABLED === "true" &&
    process.env.CTIS_DOCUMENT_RELINK_ENABLED === "true";
}

async function baseAccess(): Promise<
  { ok: true; actorId: string } |
  { ok: false; status: 401 | 403 }
> {
  let actorId: string | null = null;
  for (const permission of [
    "documents:read", "administration:manage-master-data",
    "stakeholders:read", "activities:read",
  ]) {
    const result = await requireServerPermission(permission);
    if (!result.ok) return { ok: false, status: result.status };
    if (actorId && result.actor.id !== actorId) return { ok: false, status: 403 };
    actorId = result.actor.id;
  }
  return actorId ? { ok: true, actorId } : { ok: false, status: 403 };
}

function folderPermission(folderKey: string, mode: "read" | "write"): string | null {
  const folder = resolveDocumentFolder(folderKey);
  if (!folder) return null;
  return folder.key === "nda-pks"
    ? mode === "read" ? "stakeholder-nda:read" : "stakeholder-nda:create"
    : folder.group === "stakeholder"
      ? mode === "read" ? "stakeholders:read" : "stakeholders:update"
      : "administration:read";
}

async function requireCategory(folderKey: string, mode: "read" | "write") {
  const permission = folderPermission(folderKey, mode);
  if (!permission) return { ok: false as const, status: 400 };
  const result = await requireServerPermission(permission);
  return result.ok
    ? { ok: true as const }
    : { ok: false as const, status: result.status };
}

function handleError(caught: unknown): Response {
  if (caught instanceof DocumentRelinkError) {
    const messages: Record<DocumentRelinkError["code"], string> = {
      INVALID_REQUEST: "Data perbaikan tautan tidak valid.",
      NOT_REGISTERED: "Metadata dokumen tidak ditemukan atau sedang diarsipkan.",
      NOT_MISSING: "Identitas lama masih terlihat atau tidak dapat dipastikan pada nama lama. Periksa file atau tinjau perubahan versi.",
      FILE_ID_UNAVAILABLE: "Dokumen lama tidak memiliki File ID Nextcloud yang dapat diverifikasi.",
      NO_MATCH: "Tidak ditemukan file dengan identitas yang sama.",
      CANDIDATE_CHANGED: "Identitas atau ETag file kandidat berubah. Cari ulang dahulu.",
      DESTINATION_IN_USE: "Lokasi file baru sudah tercatat sebagai dokumen lain. Perlu peninjauan admin.",
      REVISION_CONFLICT: "Metadata telah berubah. Muat ulang daftar sebelum mencoba lagi.",
      LISTING_INCOMPLETE: "Daftar file terlalu panjang untuk diverifikasi penuh. Perlu pemeriksaan admin.",
      AMBIGUOUS_MATCH: "Ditemukan lebih dari satu lokasi dengan File ID yang sama. Perlu pemeriksaan admin.",
      NDA_LINK_REQUIRED: "Dokumen masih terkait NDA formal. Kembalikan ke kategori NDA/PKS atau tinjau referensi perjanjiannya.",
    };
    return error(caught.status, caught.code, messages[caught.code]);
  }
  if (caught instanceof RegistryError) {
    return error(caught.status, caught.code, "Permintaan metadata tidak valid.");
  }
  if (caught instanceof NextcloudError) {
    return error(
      caught.code === "NOT_CONFIGURED" || caught.code === "INVALID_CONFIGURATION" ? 503 : 502,
      caught.code, "Pencarian file Nextcloud tidak dapat diverifikasi.",
    );
  }
  if (caught instanceof Prisma.PrismaClientKnownRequestError) {
    if (caught.code === "P2002" || caught.code === "P2034") {
      return error(409, "REVISION_CONFLICT", "Data berubah selama tautan ulang. Cari ulang dahulu.");
    }
  }
  console.error("Document relink failed.", {
    errorName: caught instanceof Error ? caught.name : "UnknownError",
  });
  return error(503, "RELINK_UNAVAILABLE", "Perbaikan tautan belum dapat dilakukan.");
}

function validDocumentId(id: string): boolean {
  return /^[A-Za-z0-9_-]{1,64}$/.test(id);
}

export async function GET(request: Request): Promise<Response> {
  if (!enabled()) return error(503, "RELINK_DISABLED", "Perbaikan tautan belum diaktifkan pada QA.");
  const auth = await baseAccess();
  if (!auth.ok) return error(auth.status, "FORBIDDEN", "Izin perbaikan tautan ditolak.");
  const id = new URL(request.url).searchParams.get("document_id") ?? "";
  if (!validDocumentId(id)) return error(400, "INVALID_REQUEST", "ID dokumen tidak valid.");

  try {
    const source = await prisma.document.findUnique({
      where: { id }, select: { folderKey: true },
    });
    if (!source) return error(404, "NOT_REGISTERED", "Dokumen tidak ditemukan.");
    const sourceAccess = await requireCategory(source.folderKey, "read");
    if (!sourceAccess.ok) return error(sourceAccess.status, "FORBIDDEN", "Tidak berhak membuka kategori asal.");

    const [ndaRead, stakeholderRead, internalRead] = await Promise.all([
      requireServerPermission("stakeholder-nda:read"),
      requireServerPermission("stakeholders:read"),
      requireServerPermission("administration:read"),
    ]);
    const allowedFolders = documentGroups.flatMap(group =>
      group.folders
        .filter(folder =>
          folder.key === "nda-pks" ? ndaRead.ok
            : group.key === "stakeholder" ? stakeholderRead.ok : internalRead.ok)
        .map(folder => folder.key),
    );
    // File identity search is an audited admin action, not an open provider listing.
    await prisma.auditLog.create({
      data: {
        actorId: auth.actorId, action: "document.registry.relink_search",
        entityType: "document", entityId: id,
        details: { scanned_scope: "authorized_ctis_categories" },
      },
    });
    const data = await findDocumentRelinkCandidates(id, allowedFolders);
    return Response.json({ data }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (caught) {
    return handleError(caught);
  }
}

export async function POST(request: Request): Promise<Response> {
  if (!enabled()) return error(503, "RELINK_DISABLED", "Perbaikan tautan belum diaktifkan pada QA.");
  const auth = await baseAccess();
  if (!auth.ok) return error(auth.status, "FORBIDDEN", "Izin perbaikan tautan ditolak.");
  if (!documentUploadIsSameOrigin(request)) {
    return error(403, "INVALID_ORIGIN", "Permintaan lintas situs ditolak.");
  }
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) {
    return error(415, "INVALID_CONTENT_TYPE", "Gunakan JSON untuk perbaikan tautan.");
  }
  try {
    const input = parseRelinkInput(await readRegistryJson(request));
    const source = await prisma.document.findUnique({
      where: { id: input.documentId },
      select: { folderKey: true },
    });
    if (!source) return error(404, "NOT_REGISTERED", "Dokumen tidak ditemukan.");
    for (const folderKey of [source.folderKey, input.candidateFolderKey]) {
      for (const mode of ["read", "write"] as const) {
        const access = await requireCategory(folderKey, mode);
        if (!access.ok) return error(access.status, "FORBIDDEN", "Izin kategori dokumen tidak tersedia.");
      }
    }
    const data = await relinkDocument(input, auth.actorId);
    return Response.json({ data }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (caught) {
    return handleError(caught);
  }
}
