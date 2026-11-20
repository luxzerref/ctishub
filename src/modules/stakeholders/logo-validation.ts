export const MAX_STAKEHOLDER_LOGO_BYTES = 512 * 1024;
export const MAX_STAKEHOLDER_LOGO_DIMENSION = 1024;

export class StakeholderLogoValidationError extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(code);
    this.name = "StakeholderLogoValidationError";
  }
}

const pngSignature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

/**
 * PNG-only for the first release: disallow SVG/scripts and reject malformed
 * chunk lengths and images that could decode to an excessive pixel count.
 * No external image URL is accepted.
 */
export function validateStakeholderLogoPng(bytes: Uint8Array): void {
  if (bytes.length > MAX_STAKEHOLDER_LOGO_BYTES) {
    throw new StakeholderLogoValidationError(413, "LOGO_TOO_LARGE");
  }
  if (bytes.length < 45 || !pngSignature.every((byte, index) => bytes[index] === byte)) {
    throw new StakeholderLogoValidationError(415, "INVALID_LOGO");
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint32(16, false);
  const height = view.getUint32(20, false);
  const colorType = bytes[25];
  if (
    view.getUint32(8, false) !== 13 ||
    String.fromCharCode(...bytes.subarray(12, 16)) !== "IHDR" ||
    width === 0 || height === 0 ||
    width > MAX_STAKEHOLDER_LOGO_DIMENSION ||
    height > MAX_STAKEHOLDER_LOGO_DIMENSION ||
    ![0, 2, 3, 4, 6].includes(colorType ?? -1) ||
    bytes[26] !== 0 || bytes[27] !== 0 ||
    ![0, 1].includes(bytes[28] ?? -1)
  ) {
    throw new StakeholderLogoValidationError(415, "INVALID_LOGO");
  }

  let offset = 8;
  let sawImageData = false;
  while (offset + 12 <= bytes.length) {
    const length = view.getUint32(offset, false);
    const end = offset + length + 12;
    if (length > MAX_STAKEHOLDER_LOGO_BYTES || end > bytes.length) {
      throw new StakeholderLogoValidationError(415, "INVALID_LOGO");
    }
    const kind = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    if (offset === 8 && kind !== "IHDR") {
      throw new StakeholderLogoValidationError(415, "INVALID_LOGO");
    }
    if (kind === "IDAT") sawImageData = true;
    if (kind === "IEND") {
      if (!sawImageData || length !== 0 || end !== bytes.length) {
        throw new StakeholderLogoValidationError(415, "INVALID_LOGO");
      }
      return;
    }
    offset = end;
  }
  throw new StakeholderLogoValidationError(415, "INVALID_LOGO");
}

export async function readStakeholderLogoBytes(request: Request): Promise<Uint8Array> {
  const reportedLength = Number(request.headers.get("content-length") ?? 0);
  if (reportedLength > MAX_STAKEHOLDER_LOGO_BYTES) {
    throw new StakeholderLogoValidationError(413, "LOGO_TOO_LARGE");
  }
  if (!request.body) throw new StakeholderLogoValidationError(400, "LOGO_REQUIRED");

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > MAX_STAKEHOLDER_LOGO_BYTES) {
        await reader.cancel().catch(() => {});
        throw new StakeholderLogoValidationError(413, "LOGO_TOO_LARGE");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  if (total === 0) throw new StakeholderLogoValidationError(400, "LOGO_REQUIRED");
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  validateStakeholderLogoPng(bytes);
  return bytes;
}

/** Reject cross-origin browser uploads even if cookies are sent. */
export function logoMutationIsSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  const fetchSite = request.headers.get("sec-fetch-site");
  const expected = new URL(request.url).origin;
  return (!origin || origin === expected) &&
    (!fetchSite || fetchSite === "same-origin" || fetchSite === "none");
}
