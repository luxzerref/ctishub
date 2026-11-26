import { Prisma } from "@prisma/client";

import { requireServerPermission } from "@/modules/auth/authorization";
import { logoMutationIsSameOrigin } from "@/modules/stakeholders/logo-validation";
import { stakeholderApiError } from "@/modules/stakeholders/http";
import { StakeholderMutationError } from "@/modules/stakeholders/mutations";
import {
  applyStakeholderBulkUpdate, BULK_UPDATE_MAX_BYTES, BulkUpdateError,
  exportStakeholdersForBulkUpdate, prepareStakeholderBulkUpdate,
} from "@/modules/stakeholders/bulk-update";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function error(status: number, code: string, message: string): Response {
  return stakeholderApiError(status, code, message);
}

async function authorize() {
  const read = await requireServerPermission("stakeholders:read");
  if (!read.ok) return { granted: false as const, status: read.status };
  for (const permission of ["stakeholders:update", "stakeholders:import"]) {
    const grant = await requireServerPermission(permission);
    if (!grant.ok || grant.actor.id !== read.actor.id) {
      return { granted: false as const, status: grant.ok ? 403 as const : grant.status };
    }
  }
  return { granted: true as const, actorId: read.actor.id };
}

export async function GET(request: Request): Promise<Response> {
  const permission = await authorize();
  if (!permission.granted) return error(permission.status, "FORBIDDEN", "Izin ekspor/update stakeholder belum lengkap.");
  const params = new URL(request.url).searchParams;
  const rawPage = params.get("page") ?? "1";
  if ([...params.keys()].some(key => key !== "page") ||
      !/^\d{1,3}$/.test(rawPage) || Number(rawPage) < 1 || Number(rawPage) > 100) {
    return error(400, "INVALID_PAGE", "Nomor halaman ekspor tidak valid.");
  }
  try {
    const page = Number(rawPage);
    const result = await exportStakeholdersForBulkUpdate(page);
    return new Response(new Uint8Array(result), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="ctis-stakeholder-update-batch-${page}.xlsx"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (cause) {
    if (cause instanceof BulkUpdateError) {
      return error(cause.status, cause.code, "Tidak ada stakeholder aktif pada batch ini.");
    }
    console.error("Stakeholder bulk export failed.", { errorName: cause instanceof Error ? cause.name : "UnknownError" });
    return error(500, "EXPORT_FAILED", "Data stakeholder belum dapat diunduh.");
  }
}

export async function POST(request: Request): Promise<Response> {
  const permission = await authorize();
  if (!permission.granted) return error(permission.status, "FORBIDDEN", "Izin update massal stakeholder belum lengkap.");
  if (!logoMutationIsSameOrigin(request)) return error(403, "INVALID_ORIGIN", "Permintaan lintas situs ditolak.");

  const size = Number(request.headers.get("content-length") ?? "0");
  if (!Number.isFinite(size) || size > BULK_UPDATE_MAX_BYTES + 65536) {
    return error(413, "FILE_TOO_LARGE", "File impor terlalu besar.");
  }

  try {
    const form = await request.formData();
    const file = form.get("file");
    const dryRun = form.get("dry_run");
    if (!file || typeof file === "string" || !("arrayBuffer" in file) ||
        (dryRun !== "true" && dryRun !== "false")) {
      return error(400, "INVALID_FORM", "Pilih XLSX dan jalankan pratinjau.");
    }
    if (file.size > BULK_UPDATE_MAX_BYTES) return error(413, "FILE_TOO_LARGE", "Maksimal 2 MB.");
    const prepared = await prepareStakeholderBulkUpdate(Buffer.from(await file.arrayBuffer()), file.name);

    if (dryRun === "true") {
      return Response.json({ data: { ...prepared.preview, dry_run: true } }, {
        headers: { "Cache-Control": "private, no-store" },
      });
    }
    const hash = form.get("preview_hash");
    if (typeof hash !== "string" || hash !== prepared.preview.file_hash) {
      return error(409, "PREVIEW_REQUIRED", "File berubah setelah pratinjau. Periksa ulang.");
    }
    if (prepared.preview.invalid) {
      return error(422, "INVALID_ROWS", "Ada baris invalid/konflik. Tidak ada data yang diubah.");
    }
    const updated = await applyStakeholderBulkUpdate(prepared, permission.actorId);
    return Response.json({ data: {
      ...prepared.preview, updated, dry_run: false,
    } }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (cause) {
    if (cause instanceof BulkUpdateError) {
      return error(cause.status, cause.code, "File update tidak valid atau perlu diunduh ulang.");
    }
    if (cause instanceof StakeholderMutationError) {
      return error(cause.status, cause.code, "Update gagal karena validasi atau perubahan data. Tidak ada baris yang disimpan.");
    }
    if (cause instanceof Prisma.PrismaClientKnownRequestError &&
        ["P2002", "P2003", "P2004", "P2034"].includes(cause.code)) {
      return error(409, "IMPORT_CONFLICT", "Data berubah atau ada relasi tidak valid. Seluruh update dibatalkan.");
    }
    console.error("Stakeholder bulk update failed.", {
      errorName: cause instanceof Error ? cause.name : "UnknownError",
    });
    return error(500, "UPDATE_FAILED", "Update massal gagal; tidak ada perubahan parsial.");
  }
}
