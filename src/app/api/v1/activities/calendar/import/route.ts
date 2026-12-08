import { Prisma } from "@prisma/client";
import { requireServerPermission, UserPermissionDeniedError } from "@/modules/auth/authorization";
import { ActivityMutationError } from "@/modules/activities/mutations";
import { SpreadsheetImportError } from "@/modules/admin/import/spreadsheet";
import { IcsImportError, maxIcsBytes, maxIcsEvents, parseCalendarIcs } from "@/modules/activities/ics-import";
import { calendarImportPermissions, commitCalendarIcs, previewCalendarIcs } from "@/modules/activities/ics-import-service";

export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store" };
function fail(status: number, code: string, message: string) {
  return Response.json({ error: { code, message } }, { status, headers });
}
async function readBytes(request: Request): Promise<Buffer> {
  const length = Number(request.headers.get("content-length") ?? 0);
  if (!Number.isFinite(length) || length < 0 || length > maxIcsBytes || !request.body) {
    throw new IcsImportError(413, "FILE_SIZE", "Ukuran file maksimal 1 MiB.");
  }
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxIcsBytes) {
        await reader.cancel();
        throw new IcsImportError(413, "FILE_SIZE", "Ukuran file maksimal 1 MiB.");
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  return Buffer.concat(chunks);
}

export async function POST(request: Request) {
  const authorization = await requireServerPermission(calendarImportPermissions[0]);
  if (!authorization.ok) return fail(authorization.status, "FORBIDDEN", "Akses kalender tidak tersedia.");
  if (!calendarImportPermissions.every(permission => authorization.actor.permissions.has(permission))) {
    return fail(403, "FORBIDDEN", "Izin impor dan tambah kegiatan diperlukan.");
  }
  // Raw calendar body, not a remote URL; prevent cross-origin browser submissions.
  if (request.headers.get("sec-fetch-site") === "cross-site" ||
      request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "text/calendar") {
    return fail(400, "INVALID_CONTENT_TYPE", "Gunakan file .ics melalui halaman Kalender.");
  }
  const query = new URL(request.url).searchParams;
  const mode = query.get("mode");
  const type = query.get("activity_type") ?? "";
  if (mode !== "preview" && mode !== "commit") return fail(400, "INVALID_MODE", "Pilih pratinjau atau konfirmasi impor.");
  try {
    const bytes = await readBytes(request);
    const rows = parseCalendarIcs(bytes);
    if (mode === "preview") {
      return Response.json({ data: await previewCalendarIcs(rows, bytes, type, authorization.actor.id) }, { headers });
    }
    const token = request.headers.get("x-ctis-preview-token") ?? "";
    const selection = query.get("selected") ?? "";
    if (!token || !/^\d{1,3}(,\d{1,3})*$/.test(selection) || selection.length > maxIcsEvents * 4) {
      return fail(409, "PREVIEW_REQUIRED", "Lakukan pratinjau dan pilih agenda terlebih dahulu.");
    }
    const selected = selection.split(",").map(Number);
    if (selected.length > maxIcsEvents || selected.some(row => row < 1 || row > maxIcsEvents)) {
      return fail(422, "INVALID_SELECTION", "Pilihan agenda tidak valid.");
    }
    return Response.json({ data: await commitCalendarIcs(rows, bytes, type, authorization.actor.id, token, selected) }, { headers });
  } catch (error) {
    if (error instanceof IcsImportError) return fail(error.status, error.code, error.message);
    if (error instanceof UserPermissionDeniedError) return fail(403, "FORBIDDEN", "Izin impor sudah berubah.");
    if (error instanceof SpreadsheetImportError) return fail(error.status, error.code, "Pratinjau kedaluwarsa, berubah, atau tidak tersedia. Lakukan pratinjau ulang.");
    if (error instanceof ActivityMutationError) return fail(error.status, error.code, "Data kegiatan tidak dapat disimpan. Periksa pilihan dan pratinjau.");
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2034"].includes(error.code)) {
      return fail(409, "IMPORT_CONFLICT", "Data berubah selama impor. Lakukan pratinjau ulang.");
    }
    console.error("Calendar ICS import failed.", { errorName: error instanceof Error ? error.name : "UnknownError" });
    return fail(500, "IMPORT_FAILED", "Impor kalender gagal. Tidak ada penyimpanan parsial.");
  }
}
