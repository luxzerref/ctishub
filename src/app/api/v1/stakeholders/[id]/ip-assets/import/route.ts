import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { requireServerPermission } from "@/modules/auth/authorization";
import { documentUploadIsSameOrigin } from "@/modules/documents/upload-validation";
import {
  createStakeholderIpAsset,
  parseIpAssetInput,
  StakeholderDomainMutationError,
} from "@/modules/stakeholders/domain-mutations";
import {
  IP_CSV_HEADERS,
  MAX_IP_CSV_BYTES,
  MAX_IP_CSV_ROWS,
} from "@/modules/stakeholders/ip-whitelist-csv";
import { stakeholderApiError } from "@/modules/stakeholders/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function error(status: number, code: string, message: string): Response {
  return stakeholderApiError(status, code, message);
}

async function readBoundedJson(request: Request): Promise<unknown> {
  const maxBytes = MAX_IP_CSV_BYTES * 2; // JSON escaping can expand UTF-8 CSV.
  const declared = request.headers.get("content-length");
  if (declared && (!/^\d+$/.test(declared) || Number(declared) > maxBytes)) {
    throw new Error("BODY_TOO_LARGE");
  }
  if (!request.body) throw new Error("INVALID_BODY");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new Error("BODY_TOO_LARGE");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return JSON.parse(new TextDecoder().decode(body)) as unknown;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const permission = await requireServerPermission("stakeholder-ip:create");
  if (!permission.ok) return error(permission.status, "FORBIDDEN", "Izin menambah aset IP ditolak.");
  const readPermission = await requireServerPermission("stakeholders:read");
  if (!readPermission.ok || readPermission.actor.id !== permission.actor.id) {
    return error(403, "FORBIDDEN", "Izin membaca stakeholder diperlukan.");
  }
  const { id } = await context.params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) {
    return error(404, "NOT_FOUND", "Stakeholder tidak ditemukan.");
  }
  if (!documentUploadIsSameOrigin(request)) {
    return error(403, "INVALID_ORIGIN", "Impor lintas situs ditolak.");
  }
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) {
    return error(415, "INVALID_CONTENT_TYPE", "Gunakan JSON dari CSV yang tervalidasi.");
  }

  try {
    const payload = await readBoundedJson(request);
    if (!payload || typeof payload !== "object" || Array.isArray(payload) ||
        Object.keys(payload).some(key => key !== "rows") ||
        !("rows" in payload) || !Array.isArray(payload.rows) ||
        payload.rows.length < 1 || payload.rows.length > MAX_IP_CSV_ROWS) {
      return error(400, "INVALID_ROWS", "Impor memerlukan 1 sampai 50 IP.");
    }

    // Validate the complete batch before the first DB write. A status column is
    // forbidden: uploading an IP must never claim an existing whitelist approval.
    const seen = new Set<string>();
    const rows = payload.rows.map((item: unknown, index: number) => {
      if (!item || typeof item !== "object" || Array.isArray(item) ||
          Object.keys(item).some(key => !(IP_CSV_HEADERS as readonly string[]).includes(key))) {
        throw new StakeholderDomainMutationError(400, "INVALID_FIELD", "baris_" + (index + 1));
      }
      const value = item as Record<string, unknown>;
      const ip = typeof value.ip_cidr === "string" ? value.ip_cidr.trim() : "";
      const normalized = {
        ...value,
        label: typeof value.label === "string" && value.label.trim()
          ? value.label : "IP " + ip,
      };
      const input = parseIpAssetInput(normalized);
      const key = input.ipCidr!.toLowerCase();
      if (seen.has(key)) {
        throw new StakeholderDomainMutationError(409, "DUPLICATE_IP_ASSET", "ip_cidr");
      }
      seen.add(key);
      return input;
    });

    // One transaction for assets + pending requests + audit + activity.
    // Any duplicate or permission failure rolls back the entire import.
    const ids = await prisma.$transaction(async transaction => {
      const stakeholder = await transaction.stakeholder.findFirst({
        where: { id, archivedAt: null },
        select: { id: true },
      });
      if (!stakeholder) throw new StakeholderDomainMutationError(404, "NOT_FOUND");
      const created: string[] = [];
      for (const input of rows) {
        created.push(await createStakeholderIpAsset(id, input, permission.actor.id, transaction));
      }
      return created;
    }, { maxWait: 5_000, timeout: 60_000 });

    return Response.json({ data: { imported: ids.length, stakeholder_id: id } }, {
      status: 201, headers: { "Cache-Control": "private, no-store" },
    });
  } catch (caught) {
    if (caught instanceof StakeholderDomainMutationError) {
      return error(caught.status, caught.code,
        caught.code === "DUPLICATE_IP_ASSET"
          ? "Ada IP yang sudah tercatat untuk stakeholder ini. Tidak ada data yang diimpor."
          : caught.code === "NOT_FOUND"
            ? "Stakeholder tidak ditemukan atau sudah diarsipkan."
            : "Baris CSV tidak valid: " + (caught.field ?? "periksa kolom") + ".");
    }
    if (caught instanceof Error && caught.message === "INVALID_BODY") {
      return error(400, "INVALID_BODY", "Isi impor CSV tidak tersedia.");
    }
    if (caught instanceof SyntaxError) return error(400, "INVALID_JSON", "Format data CSV tidak valid.");
    if (caught instanceof Error && caught.message === "BODY_TOO_LARGE") {
      return error(413, "BODY_TOO_LARGE", "Data impor melebihi batas 128 KB CSV.");
    }
    if (caught instanceof Prisma.PrismaClientKnownRequestError &&
        (caught.code === "P2002" || caught.code === "P2034")) {
      return error(409, "IMPORT_CONFLICT", "IP duplikat atau konflik saat impor. Tidak ada baris yang disimpan.");
    }
    console.error("Stakeholder IP import failed.", {
      errorName: caught instanceof Error ? caught.name : "UnknownError",
    });
    return error(500, "IMPORT_FAILED", "Impor IP gagal; seluruh baris dibatalkan.");
  }
}
