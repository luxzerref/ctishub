import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { requireServerPermission } from "@/modules/auth/authorization";
import { documentUploadIsSameOrigin } from "@/modules/documents/upload-validation";
import { servicePermissionError, infrastructureApiError, permissionError } from "@/modules/infrastructure/http";
import { VM_CSV_HEADERS, MAX_VM_CSV_ROWS, MAX_VM_CSV_BYTES } from "@/modules/infrastructure/vm-assets/csv";
import { parseVmAssetMutation, VmAssetInputError } from "@/modules/infrastructure/vm-assets/contract";
import { createVmAsset } from "@/modules/infrastructure/vm-assets/mutations";
import { resolveReferenceAlias } from "@/modules/reference/resolve";
import { vmImportIdentity } from "@/modules/infrastructure/vm-assets/import-identity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function error(status: number, code: string, message: string): Response {
  return infrastructureApiError(status, code, message);
}

/** Read bounded JSON. Never accept arbitrary-sized import bodies. */
async function readJson(request: Request): Promise<unknown> {
  const declared = request.headers.get("content-length");
  const maxBytes = MAX_VM_CSV_BYTES * 2;
  if (declared && (!/^\d+$/.test(declared) || Number(declared) > maxBytes)) {
    throw new Error("TOO_LARGE");
  }
  if (!request.body) throw new Error("INVALID_BODY");
  const reader = request.body.getReader();
  const parts: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (!value) continue;
      length += value.byteLength;
      if (length > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new Error("TOO_LARGE");
      }
      parts.push(value);
    }
  } finally { reader.releaseLock(); }
  const all = new Uint8Array(length);
  let position = 0;
  for (const part of parts) { all.set(part, position); position += part.length; }
  return JSON.parse(new TextDecoder().decode(all)) as unknown;
}

export async function POST(request: Request): Promise<Response> {
  const authorization = await requireServerPermission("vm-assets:create");
  if (!authorization.ok) return permissionError(authorization.status);
  if (!documentUploadIsSameOrigin(request)) {
    return error(403, "INVALID_ORIGIN", "Permintaan lintas situs ditolak.");
  }
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) {
    return error(415, "INVALID_CONTENT_TYPE", "Gunakan JSON hasil parsing CSV.");
  }
  try {
    const payload = await readJson(request);
    if (!payload || typeof payload !== "object" || Array.isArray(payload) ||
        Object.keys(payload).some(key => key !== "rows") ||
        !("rows" in payload) || !Array.isArray(payload.rows) ||
        !payload.rows.length || payload.rows.length > MAX_VM_CSV_ROWS) {
      return error(400, "INVALID_ROWS", "Impor memerlukan 1-50 baris VM.");
    }
    const seen = new Set<string>();
    const rows = payload.rows.map((row: unknown, index: number) => {
      if (!row || typeof row !== "object" || Array.isArray(row) ||
          Object.keys(row).some(key => !(VM_CSV_HEADERS as readonly string[]).includes(key))) {
        throw new VmAssetInputError("INVALID_FIELD", "row_" + (index + 1));
      }
      const input = parseVmAssetMutation(row);
      // CSV uses the same default as the quick-create VM form.
      input.status ??= "running";
      const key = (input.assetCode ?? vmImportIdentity(input)).toLowerCase();
      if (seen.has(key)) throw new VmAssetInputError("INVALID_FIELD", "duplicate_asset_code");
      seen.add(key);
      return input;
    });
    // All-or-nothing: one invalid/duplicate VM rolls back the entire CSV.
    const ids = await prisma.$transaction(async transaction => {
      const created: string[] = [];
      const referenceFields = [
        ["operatingSystem", "vm_operating_system"], ["hypervisor", "vm_hypervisor"], ["environment", "vm_environment"],
      ] as const;
      const categories = referenceFields.filter(([field]) => rows.some(row => Boolean(row[field]))).map(([, category]) => category);
      const choices = categories.length ? await transaction.referenceOption.findMany({
        where: { isActive: true, category: { in: categories } },
        select: { id: true, category: true, code: true, label: true, importAlias: true, importAliases: { select: { alias: true } } },
      }) : [];
      for (const input of rows) {
        for (const [field, category] of referenceFields) {
          const value = input[field];
          if (!value) continue;
          const resolved = resolveReferenceAlias(value, choices.filter(item => item.category === category));
          if (!resolved) throw new VmAssetInputError("INVALID_FIELD", field);
          input[field] = resolved;
        }
        created.push(input.assetCode ? await createVmAsset(input, authorization.actor.id, undefined, transaction)
          : await createVmAsset(input, authorization.actor.id, undefined, transaction, vmImportIdentity(input)));
      }
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxWait: 5_000, timeout: 60_000 });
    return Response.json({ data: { imported: ids.length } }, {
      status: 201, headers: { "Cache-Control": "private, no-store" },
    });
  } catch (caught) {
    const denied = servicePermissionError(caught);
    if (denied) return denied;
    if (caught instanceof VmAssetInputError) {
      return error(400, caught.code, "Kolom CSV tidak valid: " + (caught.field ?? "periksa data") + ".");
    }
    if (caught instanceof Error && caught.message === "VM_IMPORT_DUPLICATE") {
      return error(409, "IMPORT_CONFLICT", "Nama atau hostname VM sudah terdaftar. Tidak ada baris yang diimpor.");
    }
    if (caught instanceof SyntaxError) return error(400, "INVALID_JSON", "Format data CSV tidak valid.");
    if (caught instanceof Error && caught.message === "TOO_LARGE") {
      return error(413, "TOO_LARGE", "Data impor melebihi batas.");
    }
    if (caught instanceof Prisma.PrismaClientKnownRequestError &&
        (caught.code === "P2002" || caught.code === "P2034")) {
      return error(409, "IMPORT_CONFLICT", "Ada kode VM duplikat atau perubahan bersamaan. Tidak ada baris yang diimpor.");
    }
    console.error("VM CSV import failed.", {
      errorName: caught instanceof Error ? caught.name : "UnknownError",
    });
    return error(500, "IMPORT_FAILED", "Impor gagal; tidak ada VM yang disimpan.");
  }
}
