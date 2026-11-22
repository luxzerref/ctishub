/** Small, bounded, non-executable document uploads for the CTIS file manager. */
export const MAX_DOCUMENT_UPLOAD_BYTES = 20 * 1024 * 1024;

const mimeTypes: Record<string, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

export class DocumentUploadValidationError extends Error {
  constructor(
    readonly code: "FILE_REQUIRED" | "FILE_TOO_LARGE" | "INVALID_FILE_NAME" | "UNSUPPORTED_FILE",
    readonly status: 400 | 413 | 415,
  ) {
    super(code);
    this.name = "DocumentUploadValidationError";
  }
}

export function validateDocumentFileName(value: string): { filename: string; mimeType: string; extension: string } {
  const filename = value.normalize("NFC");
  if (
    !filename || filename.length > 180 ||
    filename.startsWith(".") || filename.startsWith(" ") ||
    filename.endsWith(".") || filename.endsWith(" ") ||
    filename.includes("..") || filename.includes("/") || filename.includes("\\") ||
    /[\u0000-\u001f\u007f<>:"|?*#%]/u.test(filename)
  ) throw new DocumentUploadValidationError("INVALID_FILE_NAME", 400);

  const extension = filename.split(".").pop()?.toLowerCase() ?? "";
  const mimeType = mimeTypes[extension];
  if (!mimeType) throw new DocumentUploadValidationError("UNSUPPORTED_FILE", 415);
  return { filename, mimeType, extension };
}

export function validateDocumentBytes(bytes: Uint8Array, extension: string): void {
  if (!bytes.length) throw new DocumentUploadValidationError("FILE_REQUIRED", 400);
  if (bytes.byteLength > MAX_DOCUMENT_UPLOAD_BYTES) {
    throw new DocumentUploadValidationError("FILE_TOO_LARGE", 413);
  }

  if (extension === "pdf") {
    const signature = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-
    if (!signature.every((byte, index) => bytes[index] === byte)) {
      throw new DocumentUploadValidationError("UNSUPPORTED_FILE", 415);
    }
    return;
  }

  // OOXML containers are ZIP files. Require both the ZIP signature and a
  // characteristic package entry (stored uncompressed in the ZIP directory).
  if (bytes.byteLength < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b ||
      bytes[2] !== 0x03 || bytes[3] !== 0x04) {
    throw new DocumentUploadValidationError("UNSUPPORTED_FILE", 415);
  }
  const marker = {
    docx: "word/document.xml",
    xlsx: "xl/workbook.xml",
    pptx: "ppt/presentation.xml",
  }[extension];
  if (!marker || !Buffer.from(bytes).includes(Buffer.from(marker, "ascii"))) {
    throw new DocumentUploadValidationError("UNSUPPORTED_FILE", 415);
  }
}

export async function readDocumentUploadBytes(request: Request): Promise<Uint8Array> {
  const header = request.headers.get("content-length");
  if (header !== null) {
    if (!/^\d+$/.test(header)) throw new DocumentUploadValidationError("FILE_TOO_LARGE", 413);
    const reported = Number(header);
    if (!Number.isSafeInteger(reported) || reported > MAX_DOCUMENT_UPLOAD_BYTES) {
      throw new DocumentUploadValidationError("FILE_TOO_LARGE", 413);
    }
  }
  if (!request.body) throw new DocumentUploadValidationError("FILE_REQUIRED", 400);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let count = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (!value) continue;
      count += value.byteLength;
      if (count > MAX_DOCUMENT_UPLOAD_BYTES) {
        await reader.cancel().catch(() => {});
        throw new DocumentUploadValidationError("FILE_TOO_LARGE", 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  if (!count) throw new DocumentUploadValidationError("FILE_REQUIRED", 400);
  const result = new Uint8Array(count);
  let cursor = 0;
  for (const bytes of chunks) {
    result.set(bytes, cursor);
    cursor += bytes.byteLength;
  }
  return result;
}

/** Cross-site upload attempts cannot use the authenticated user's cookies. */
export function documentUploadIsSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  const fetchSite = request.headers.get("sec-fetch-site");
  const expected = new URL(request.url).origin;
  return origin === expected && (!fetchSite || fetchSite === "same-origin" || fetchSite === "none");
}
