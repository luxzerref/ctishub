import { Prisma } from "@prisma/client";
import { authorizeDocumentAction } from "@/modules/documents/file-actions-authorization";
import { documentUploadIsSameOrigin } from "@/modules/documents/upload-validation";
import { readRegistryJson, RegistryError } from "@/modules/documents/registry-validation";
import { FileActionError } from "@/modules/documents/nextcloud-file-actions";
import { NextcloudError } from "@/modules/documents/nextcloud";
import { parseReplacementRequest, previewReplacement, confirmReplacement, ReplacementError } from "@/modules/documents/document-replacement";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };
function error(status: number, code: string, message: string) {
  return Response.json({ error: { code, message } }, { status, headers });
}
export async function POST(request: Request) {
  if (process.env.CTIS_DOCUMENT_REGISTRY_ENABLED !== "true" ||
      process.env.CTIS_DOCUMENT_INDEX_ENABLED !== "true" ||
      process.env.CTIS_DOCUMENT_RELINK_ENABLED !== "true") {
    return error(503, "REVIEW_DISABLED", "Tinjauan versi belum diaktifkan.");
  }
  if (!documentUploadIsSameOrigin(request)) return error(403, "INVALID_ORIGIN", "Permintaan lintas situs ditolak.");
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) {
    return error(415, "INVALID_CONTENT_TYPE", "Gunakan JSON.");
  }
  try {
    const input = parseReplacementRequest(await readRegistryJson(request));
    // Both category read AND write, plus existing administrator/reference grants.
    const read = await authorizeDocumentAction(input.target.folderKey, "read");
    if (!read.ok) return error(read.status, "FORBIDDEN", read.message);
    const write = await authorizeDocumentAction(input.target.folderKey, "archive");
    if (!write.ok) return error(write.status, "FORBIDDEN", write.message);
    if (read.actorId !== write.actorId) return error(403, "FORBIDDEN", "Identitas pengguna berubah.");
    const data = input.mode === "review" ? await previewReplacement(input.target)
      : await confirmReplacement(input.target, write.actorId);
    return Response.json({ data }, { headers });
  } catch (caught) {
    if (caught instanceof ReplacementError) return error(caught.status, caught.code, caught.message);
    if (caught instanceof RegistryError) return error(caught.status, caught.code, "Permintaan tidak valid.");
    if (caught instanceof FileActionError) return error(caught.status, caught.code,
      caught.code === "NOT_FOUND" ? "File belum tersedia pada lokasi lama. Periksa Nextcloud atau gunakan relink."
        : "Identitas kandidat belum dapat diperiksa.");
    if (caught instanceof NextcloudError) return error(502, caught.code, "Nextcloud tidak tersedia.");
    if (caught instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2034"].includes(caught.code)) {
      return error(409, "REVISION_CONFLICT", "Data berubah selama konfirmasi. Lakukan pemeriksaan ulang.");
    }
    console.error("Document replacement review failed.", { errorName: caught instanceof Error ? caught.name : "UnknownError" });
    return error(503, "REVIEW_FAILED", "Tinjauan belum dapat diselesaikan.");
  }
}
