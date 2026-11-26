/**
 * Browser-only image normalization for stakeholder logos.
 *
 * Editors can select PNG, JPEG/JFIF or WebP. The server still accepts only verified
 * PNG bytes, so no new image parser, external URL or migration is required.
 * Draw/re-encode to strip metadata and resize large originals before upload.
 */
export const MAX_STAKEHOLDER_LOGO_SOURCE_BYTES = 5 * 1024 * 1024;
export const MAX_STAKEHOLDER_LOGO_OUTPUT_BYTES = 512 * 1024;
export const MAX_STAKEHOLDER_LOGO_OUTPUT_DIMENSION = 1024;
const MAX_SOURCE_DIMENSION = 8192;

const allowedMimeTypes = new Set(["image/png", "image/jpeg", "image/webp"]);
const allowedExtensions = /\.(?:png|jpe?g|jfif|webp)$/i;

export function stakeholderLogoSourceAllowed(
  file: Pick<File, "name" | "type" | "size">,
): boolean {
  if (file.size < 1 || file.size > MAX_STAKEHOLDER_LOGO_SOURCE_BYTES) return false;
  const type = file.type.trim().toLowerCase();
  // File.type may be empty on some devices; the browser image decoder
  // still needs to successfully decode the bytes before any upload occurs.
  // Never allow active-image extensions such as .svg, even if MIME is spoofed.
  const extension = /\.[A-Za-z0-9]+$/.exec(file.name)?.[0] ?? "";
  if (extension && !allowedExtensions.test(extension)) return false;
  // Windows often marks .jfif as image/jpeg, image/pjpeg, image/jfif,
  // or application/octet-stream. Byte signature and decoding still govern
  // whether the browser can convert it to the server's required PNG format.
  const isJfif = /\.jfif$/i.test(file.name);
  return allowedMimeTypes.has(type) ||
    (isJfif && ["image/pjpeg", "image/jfif", "application/octet-stream"].includes(type)) ||
    (!type && allowedExtensions.test(file.name));
}

export function detectStakeholderLogoMime(signature: Uint8Array): string | null {
  if (signature.length >= 8 &&
      [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => signature[index] === value)) {
    return "image/png";
  }
  if (signature.length >= 3 && signature[0] === 255 && signature[1] === 216 && signature[2] === 255) {
    return "image/jpeg";
  }
  if (signature.length >= 12 &&
      String.fromCharCode(...signature.subarray(0, 4)) === "RIFF" &&
      String.fromCharCode(...signature.subarray(8, 12)) === "WEBP") {
    return "image/webp";
  }
  return null;
}

export class StakeholderLogoConversionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StakeholderLogoConversionError";
  }
}

function encodePng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((result) => {
        if (!result || result.type !== "image/png") {
          reject(new StakeholderLogoConversionError("Gambar gagal dikonversi menjadi PNG."));
        } else {
          resolve(result);
        }
      }, "image/png");
    } catch {
      reject(new StakeholderLogoConversionError("Browser tidak dapat memproses gambar ini."));
    }
  });
}

/**
 * Resizing is always aspect-ratio preserving and never upscales an image.
 * This operation runs only after a user selects Upload; network storage
 * still receives PNG with the existing strict server-side validation.
 */
export async function normalizeStakeholderLogo(file: File): Promise<Blob> {
  if (!stakeholderLogoSourceAllowed(file)) {
    throw new StakeholderLogoConversionError(
      "Pilih PNG, JPG/JPEG, JFIF, atau WebP berukuran maksimal 5 MB.",
    );
  }
  const signature = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const detectedType = detectStakeholderLogoMime(signature);
  if (!detectedType) {
    throw new StakeholderLogoConversionError(
      "Isi file bukan gambar PNG, JPG/JPEG, JFIF, atau WebP yang valid.",
    );
  }
  // The file extension and browser MIME are convenience hints; the signature
  // is the format gate. The PNG-only server validates the final raster output.
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const loaded = new Image();
      loaded.onload = () => resolve(loaded);
      loaded.onerror = () => reject(new StakeholderLogoConversionError(
        "Gambar tidak dapat dibaca. Pilih file PNG, JPG/JPEG, JFIF, atau WebP yang valid.",
      ));
      loaded.src = objectUrl;
    });
    const width = image.naturalWidth;
    const height = image.naturalHeight;
    if (!width || !height || width > MAX_SOURCE_DIMENSION || height > MAX_SOURCE_DIMENSION) {
      throw new StakeholderLogoConversionError(
        "Dimensi gambar tidak valid atau terlalu besar (maksimal 8192 px).",
      );
    }
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new StakeholderLogoConversionError("Browser tidak mendukung pemrosesan gambar.");

    const initialScale = Math.min(1, MAX_STAKEHOLDER_LOGO_OUTPUT_DIMENSION / Math.max(width, height));
    let size = Math.max(1, Math.round(Math.max(width, height) * initialScale));
    for (;;) {
      const scale = size / Math.max(width, height);
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const png = await encodePng(canvas);
      if (png.size <= MAX_STAKEHOLDER_LOGO_OUTPUT_BYTES) return png;
      if (size <= 64) break;
      size = Math.max(64, Math.floor(size * 0.75));
    }
    throw new StakeholderLogoConversionError(
      "Logo tetap terlalu besar setelah diperkecil. Coba gambar dengan detail lebih sedikit.",
    );
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
