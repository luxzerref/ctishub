import type { DocumentRegistryInput } from "@/modules/documents/registry-types";
import { resolveDocumentFolder } from "@/modules/documents/catalog";

export type RegistryErrorCode =
  "INVALID_INPUT" | "INVALID_FOLDER" | "FILE_NOT_FOUND" | "FILE_CHANGED" |
  "REVISION_CONFLICT" | "REFERENCE_NOT_FOUND" | "FILE_ALREADY_REGISTERED";

export class RegistryError extends Error {
  constructor(
    readonly status: 400 | 404 | 409,
    readonly code: RegistryErrorCode,
  ) {
    super(code);
    this.name = "RegistryError";
  }
}

function fail(): never { throw new RegistryError(400, "INVALID_INPUT"); }

function optionalText(value: unknown, maxLength: number): string | null {
  if (value === null || value === "" || value === undefined) return null;
  if (typeof value !== "string") fail();
  const v = value.trim().normalize("NFC");
  if (v.length > maxLength || /[\u0000-\u001f\u007f]/u.test(v)) fail();
  return v || null;
}

function mandatoryText(value: unknown, maxLength: number): string {
  const v = optionalText(value, maxLength);
  if (v === null) fail();
  return v;
}

function parseDate(value: unknown): Date | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) fail();
  const date = new Date(value + "T00:00:00.000Z");
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) fail();
  return date;
}

function parseIds(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > 25) fail();
  const ids: string[] = [];
  for (const id of value) {
    if (typeof id !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(id)) fail();
    if (!ids.includes(id)) ids.push(id);
  }
  return ids;
}

export function parseRegistryInput(value: unknown): DocumentRegistryInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail();
  const input = value as Record<string, unknown>;
  const allowed = [
    "folder_key", "file_name", "title", "reference_number", "document_date",
    "classification", "notes", "stakeholder_ids", "activity_ids", "expected_revision", "document_id",
  ];
  if (Object.keys(input).some(key => !allowed.includes(key))) fail();
  const folderKey = mandatoryText(input.folder_key, 60);
  if (!resolveDocumentFolder(folderKey)) throw new RegistryError(400, "INVALID_FOLDER");
  const fileName = mandatoryText(input.file_name, 255);
  if (fileName !== fileName.trim() || fileName.includes("/") || fileName.includes("\\") ||
      fileName === "." || fileName === "..") fail();

  const documentId = input.document_id;
  if (documentId !== undefined && (typeof documentId !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(documentId))) fail();
  const revision = input.expected_revision;
  if (revision !== null && revision !== undefined &&
      (!Number.isSafeInteger(revision) || (revision as number) < 1 || (revision as number) > 1_000_000)) fail();

  return {
    folderKey,
    fileName,
    title: optionalText(input.title, 200) ?? fileName,
    referenceNumber: optionalText(input.reference_number, 160),
    documentDate: parseDate(input.document_date),
    classification: optionalText(input.classification, 80),
    notes: optionalText(input.notes, 1500),
    stakeholderIds: parseIds(input.stakeholder_ids),
    activityIds: parseIds(input.activity_ids),
    expectedRevision: revision === null || revision === undefined ? null : revision as number,
    ...(typeof documentId === "string" ? { expectedDocumentId: documentId } : {}),
  };
}

/** A strict 16 KiB cap on registry metadata requests. */
export async function readRegistryJson(request: Request): Promise<unknown> {
  const maximum = 16_384;
  const contentLength = request.headers.get("content-length");
  if (contentLength !== null) {
    const number = Number(contentLength);
    if (!Number.isSafeInteger(number) || number > maximum) fail();
  }
  if (!request.body) fail();
  const reader = request.body.getReader();
  let size = 0;
  const chunks: Uint8Array[] = [];
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      size += value.byteLength;
      if (size > maximum) {
        await reader.cancel().catch(() => {});
        fail();
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  if (!size) fail();
  const bytes = new Uint8Array(size);
  let cursor = 0;
  for (const chunk of chunks) { bytes.set(chunk, cursor); cursor += chunk.byteLength; }
  try { return JSON.parse(new TextDecoder().decode(bytes)) as unknown; }
  catch { fail(); }
}
