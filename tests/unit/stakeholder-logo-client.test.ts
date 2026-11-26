import { afterEach, describe, expect, it, vi } from "vitest";

import {
  detectStakeholderLogoMime,
  MAX_STAKEHOLDER_LOGO_SOURCE_BYTES,
  normalizeStakeholderLogo,
  stakeholderLogoSourceAllowed,
} from "@/modules/stakeholders/logo-client";

const jpegSignature = new Uint8Array([255, 216, 255, 224, 0, 16]);
const pngSignature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
const webpSignature = new TextEncoder().encode("RIFFxxxxWEBP");

function fakeFile(name: string, type: string, signature: Uint8Array): File {
  return {
    name, type, size: signature.byteLength,
    slice: () => ({ arrayBuffer: async () => Uint8Array.from(signature).buffer }),
  } as unknown as File;
}

describe("Stakeholder logo browser normalization", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("accepts PNG, JPEG and WebP files (including JPG and missing browser MIME)", () => {
    expect(stakeholderLogoSourceAllowed({ name: "logo.png", type: "image/png", size: 200 })).toBe(true);
    expect(stakeholderLogoSourceAllowed({ name: "logo.JPG", type: "image/jpeg", size: 200 })).toBe(true);
    expect(stakeholderLogoSourceAllowed({ name: "logo.jpeg", type: "", size: 200 })).toBe(true);
    expect(stakeholderLogoSourceAllowed({ name: "logo.webp", type: "image/webp", size: 200 })).toBe(true);
  });

  it("accepts .jfif with common browser MIME types while still requiring JPEG image bytes", () => {
    for (const type of ["image/jpeg", "image/pjpeg", "image/jfif", "application/octet-stream", ""]) {
      expect(stakeholderLogoSourceAllowed({
        name: "logo.JFIF", type, size: 200,
      })).toBe(true);
    }
    expect(stakeholderLogoSourceAllowed({ name: "logo.jfif", type: "image/svg+xml", size: 200 })).toBe(false);
    expect(detectStakeholderLogoMime(jpegSignature)).toBe("image/jpeg");
  });

  it("rejects SVG, GIF, oversized, empty, and untrusted file types", () => {
    expect(stakeholderLogoSourceAllowed({ name: "logo.svg", type: "image/svg+xml", size: 200 })).toBe(false);
    expect(stakeholderLogoSourceAllowed({ name: "logo.svg", type: "image/png", size: 200 })).toBe(false);
    expect(stakeholderLogoSourceAllowed({ name: "logo.gif", type: "image/gif", size: 200 })).toBe(false);
    expect(stakeholderLogoSourceAllowed({ name: "logo.png", type: "image/png", size: 0 })).toBe(false);
    expect(stakeholderLogoSourceAllowed({
      name: "logo.jpg", type: "image/jpeg", size: MAX_STAKEHOLDER_LOGO_SOURCE_BYTES + 1,
    })).toBe(false);
  });

  it("detects actual image signatures, not arbitrary renamed files", () => {
    expect(detectStakeholderLogoMime(jpegSignature)).toBe("image/jpeg");
    expect(detectStakeholderLogoMime(pngSignature)).toBe("image/png");
    expect(detectStakeholderLogoMime(webpSignature)).toBe("image/webp");
    expect(detectStakeholderLogoMime(new TextEncoder().encode("<svg onload='alert(1)'/>"))).toBeNull();
    expect(detectStakeholderLogoMime(new TextEncoder().encode("GIF89a"))).toBeNull();
  });

  it("rejects a mislabeled JFIF with non-image bytes", async () => {
    const invalid = fakeFile("renamed.jfif", "image/jpeg", new TextEncoder().encode("<svg onload='x'/>"));
    await expect(normalizeStakeholderLogo(invalid)).rejects.toMatchObject({
      name: "StakeholderLogoConversionError",
    });
  });

  it("rejects false PNG headers without opening an image", async () => {
    const invalid = fakeFile("fake.png", "image/png", new TextEncoder().encode("not an image"));
    await expect(normalizeStakeholderLogo(invalid)).rejects.toMatchObject({
      name: "StakeholderLogoConversionError",
    });
  });

  it("preserves aspect ratio and sends rasterized PNG within the old server limits", async () => {
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", {
      createObjectURL: () => "blob:logo-test", revokeObjectURL,
    });
    vi.stubGlobal("Image", class {
      naturalWidth = 3000;
      naturalHeight = 1500;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) { this.onload?.(); }
    });
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => ({
        clearRect: vi.fn(),
        drawImage: vi.fn(),
      }),
      toBlob: (callback: (value: Blob | null) => void) => {
        callback(new Blob([pngSignature], { type: "image/png" }));
      },
    };
    vi.stubGlobal("document", { createElement: () => canvas });
    const result = await normalizeStakeholderLogo(fakeFile("logo.jfif", "image/jpeg", jpegSignature));
    expect(result.type).toBe("image/png");
    expect(result.size).toBeLessThanOrEqual(512 * 1024);
    expect(canvas.width).toBe(1024);
    expect(canvas.height).toBe(512);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:logo-test");
  });
});
