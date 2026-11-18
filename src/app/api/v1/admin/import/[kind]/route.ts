import { Prisma } from "@prisma/client";

import { requireServerPermission } from "@/modules/auth/authorization";
import {
  type ImportKind, importDefinitions, maxImportFileBytes,
  readImportSpreadsheet, SpreadsheetImportError,
} from "@/modules/admin/import/spreadsheet";
import {
  commitSpreadsheetImport, createImportSpreadsheetTemplate, previewSpreadsheetImport,
} from "@/modules/admin/import/service";
import {
  createImportPreviewTicket, assertImportPreviewTicket,
} from "@/modules/admin/import/preview-ticket";
import { ActivityMutationError } from "@/modules/activities/mutations";
import { VmAssetInputError } from "@/modules/infrastructure/vm-assets/contract";

export const runtime = "nodejs";

const permissions: Record<ImportKind, { import: string; create: string }> = {
  activities: { import: "activities:import", create: "activities:create" },
  "vm-assets": { import: "vm-assets:import", create: "vm-assets:create" },
};

type Context = { params: Promise<{ kind: string }> };

function fail(status: number, code: string): Response {
  return Response.json({
    error: { code, message: "Proses impor belum dapat diselesaikan." },
  }, { status, headers: { "Cache-Control": "no-store" } });
}

function kindOf(value: string): ImportKind | null {
  return Object.hasOwn(importDefinitions, value) ? value as ImportKind : null;
}

async function authorize(kind: ImportKind) {
  const [importPermission, createPermission] = await Promise.all([
    requireServerPermission(permissions[kind].import),
    requireServerPermission(permissions[kind].create),
  ]);
  if (!importPermission.ok || !createPermission.ok) {
    const status = (!importPermission.ok && importPermission.status === 401) ||
      (!createPermission.ok && createPermission.status === 401) ? 401 : 403;
    return { ok: false as const, response: fail(status, status === 401 ? "UNAUTHORIZED" : "FORBIDDEN") };
  }
  return { ok: true as const, actorId: importPermission.actor.id };
}

export async function GET(request: Request, context: Context) {
  const kind = kindOf((await context.params).kind);
  if (!kind) return fail(404, "UNKNOWN_IMPORT_KIND");
  const auth = await authorize(kind);
  if (!auth.ok) return auth.response;
  const format = new URL(request.url).searchParams.get("format") || "xlsx";
  if (format !== "csv" && format !== "xlsx") return fail(400, "INVALID_FORMAT");
  try {
    const file = await createImportSpreadsheetTemplate(kind, format);
    return new Response(new Uint8Array(file), { headers: {
      "Content-Type": format === "csv" ? "text/csv; charset=utf-8"
        : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": "attachment; filename=\"ctis-" + kind + "-template." + format + "\"",
      "Cache-Control": "no-store",
    } });
  } catch (error) {
    console.error("Import template failed.", { name: error instanceof Error ? error.name : "UnknownError" });
    return fail(500, "TEMPLATE_FAILED");
  }
}

export async function POST(request: Request, context: Context) {
  const kind = kindOf((await context.params).kind);
  if (!kind) return fail(404, "UNKNOWN_IMPORT_KIND");
  const auth = await authorize(kind);
  if (!auth.ok) return auth.response;

  const contentLength = Number(request.headers.get("content-length") || 0);
  if (!Number.isFinite(contentLength) || contentLength > maxImportFileBytes + 64 * 1024) {
    return fail(413, "FILE_TOO_LARGE");
  }
  try {
    const form = await request.formData();
    const file = form.get("file");
    const dryRun = form.get("dry_run");
    if (!file || typeof file === "string" || !("arrayBuffer" in file)) return fail(400, "FILE_REQUIRED");
    if (dryRun !== "true" && dryRun !== "false") return fail(400, "INVALID_DRY_RUN");
    if (file.size > maxImportFileBytes) return fail(413, "FILE_TOO_LARGE");

    const bytes = Buffer.from(await file.arrayBuffer());
    const rows = await readImportSpreadsheet(bytes, file.name, kind);

    if (dryRun === "true") {
      const preview = await previewSpreadsheetImport(kind, rows);
      const previewToken = createImportPreviewTicket(kind, auth.actorId, bytes);
      return Response.json({ data: { ...preview, preview_token: previewToken, dry_run: true } },
        { headers: { "Cache-Control": "no-store" } });
    }

    const ticket = form.get("preview_token");
    if (typeof ticket !== "string") return fail(409, "PREVIEW_REQUIRED");
    assertImportPreviewTicket(ticket, kind, auth.actorId, bytes);
    const result = await commitSpreadsheetImport(kind, rows, auth.actorId);
    return Response.json({ data: { ...result, dry_run: false } },
      { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof SpreadsheetImportError) return fail(error.status, error.code);
    if (error instanceof ActivityMutationError) return fail(error.status, error.code);
    if (error instanceof VmAssetInputError) return fail(422, error.code);
    if (error instanceof Prisma.PrismaClientKnownRequestError &&
        ["P2002", "P2034"].includes(error.code)) {
      return fail(409, "IMPORT_CONFLICT");
    }
    if (error instanceof SyntaxError) return fail(400, "INVALID_REQUEST");
    console.error("Bulk import failed.", { kind, name: error instanceof Error ? error.name : "UnknownError" });
    return fail(500, "IMPORT_FAILED");
  }
}
