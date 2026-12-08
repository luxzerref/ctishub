import { Prisma } from "@prisma/client";
import { requireServerPermission, UserPermissionDeniedError } from "@/modules/auth/authorization";
import { ActivityMutationError } from "@/modules/activities/mutations";
import { SpreadsheetImportError } from "@/modules/admin/import/spreadsheet";
import { IcsImportError, maxIcsBytes, parseCalendarIcs } from "@/modules/activities/ics-import";
import { calendarImportPermissions, commitCalendarIcs, previewCalendarIcs } from "@/modules/activities/ics-import-service";

import { isIcsSelection, maxIcsSelections } from "@/modules/activities/ics-import-shared";

export const runtime = "nodejs";
const maxRequestBytes = maxIcsBytes + 128 * 1024;
const headers = { "Cache-Control": "no-store" };
function fail(status: number, code: string, message: string) {
  return Response.json({ error: { code, message } }, { status, headers });
}
async function readBytes(request: Request): Promise<Buffer> {
  const length = Number(request.headers.get("content-length") ?? 0);
  if (!Number.isFinite(length) || length < 0 || length > maxRequestBytes || !request.body) {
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
      if (total > maxRequestBytes) {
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
  // A bounded multipart body keeps the original file bytes and per-row
  // metadata out of URLs and request headers.
  const contentType = request.headers.get("content-type") ?? "";
  if (request.headers.get("sec-fetch-site") === "cross-site" ||
      !/^multipart\/form-data;/i.test(contentType)) {
    return fail(400, "INVALID_CONTENT_TYPE", "Gunakan file .ics melalui halaman Kalender.");
  }
  const mode = new URL(request.url).searchParams.get("mode");
  if (mode !== "preview" && mode !== "commit") return fail(400, "INVALID_MODE", "Pilih pratinjau atau konfirmasi impor.");
  try {
    const body = await readBytes(request);
    let form: FormData;
    try {
      form = await new Response(new Uint8Array(body), { headers: { "Content-Type": contentType } }).formData();
    } catch {
      return fail(400, "INVALID_FORM", "Formulir impor tidak valid.");
    }
    const file = form.get("file");
    if (!file || typeof file === "string" || !file.name.toLowerCase().endsWith(".ics") ||
        !file.size || file.size > maxIcsBytes) return fail(400, "INVALID_FILE", "Pilih file .ics maksimal 1 MiB.");
    const bytes = Buffer.from(await file.arrayBuffer());
    const rows = parseCalendarIcs(bytes);
    if (mode === "preview") {
      return Response.json({ data: await previewCalendarIcs(rows, bytes, authorization.actor.id) }, { headers });
    }
    const token = form.get("preview_token");
    const selection = form.get("selected");
    if (typeof token !== "string" || !token || typeof selection !== "string" || selection.length > 64000) {
      return fail(409, "PREVIEW_REQUIRED", "Lakukan pratinjau dan pilih agenda terlebih dahulu.");
    }
    let selected: unknown;
    try { selected = JSON.parse(selection); }
    catch { return fail(422, "INVALID_SELECTION", "Pilihan agenda tidak valid."); }
    if (!Array.isArray(selected) || !selected.length || selected.length > maxIcsSelections || !selected.every(isIcsSelection)) {
      return fail(422, "INVALID_SELECTION", "Pilih maksimal 200 agenda dan lengkapi jenis serta status kegiatan.");
    }
    return Response.json({ data: await commitCalendarIcs(rows, bytes, authorization.actor.id, token, selected) }, { headers });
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
