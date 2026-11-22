import { describe, expect, it, vi } from "vitest";

import {
  DocumentUploadValidationError, MAX_DOCUMENT_UPLOAD_BYTES,
  documentUploadIsSameOrigin, readDocumentUploadBytes,
  validateDocumentBytes, validateDocumentFileName,
} from "@/modules/documents/upload-validation";
import { uploadDocumentToNextcloud } from "@/modules/documents/nextcloud-upload";

const config: NodeJS.ProcessEnv = {
  NODE_ENV: "test",
  NEXTCLOUD_WEBDAV_BASE_URL: "https://drive.bssn.go.id/remote.php/dav/files/ACCOUNT",
  NEXTCLOUD_WEBDAV_USER: "test",
  NEXTCLOUD_APP_PASSWORD: "dummy-only",
  NEXTCLOUD_ROOT_PATH: "[ JUSTCTIS-HUB ]",
};
const pdf = new TextEncoder().encode("%PDF-1.7\n%Synthetic QA document\n");
const dummyUrl = "http://localhost:3002/api/v1/documents/nextcloud/upload?folder=sop";

function makeRequest(origin = "http://localhost:3002"): Request {
  return new Request(dummyUrl, {
    method: "POST",
    headers: {
      "Origin": origin, "Sec-Fetch-Site": "same-origin",
      "Content-Type": "application/pdf",
      "X-CTIS-Filename": encodeURIComponent("SOP Uji.pdf"),
    },
    body: pdf,
  });
}

describe("Nextcloud upload validation", () => {
  it("supports only selected document extensions", () => {
    expect(validateDocumentFileName("SOP Uji.pdf")).toMatchObject({
      mimeType: "application/pdf", extension: "pdf",
    });
    for (const name of ["../secret.pdf", ".hidden.pdf", "bad\\name.pdf", "sop.exe",
      "test.docm", "a#b.pdf", "a%2fb.pdf", "file..pdf"]) {
      expect(() => validateDocumentFileName(name)).toThrow(DocumentUploadValidationError);
    }
  });

  it("rejects disguised PDF and non-Office ZIP documents", () => {
    expect(() => validateDocumentBytes(pdf, "pdf")).not.toThrow();
    expect(() => validateDocumentBytes(new TextEncoder().encode("not a pdf"), "pdf"))
      .toThrowError(expect.objectContaining({ status: 415 }));
    const fakeZip = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0, 0]);
    expect(() => validateDocumentBytes(fakeZip, "docx")).toThrow();
    const word = new Uint8Array([
      0x50, 0x4b, 0x03, 0x04,
      ...new TextEncoder().encode("word/document.xml"),
    ]);
    expect(() => validateDocumentBytes(word, "docx")).not.toThrow();
  });

  it("enforces a bounded binary request and same-origin post", async () => {
    expect((await readDocumentUploadBytes(makeRequest())).byteLength).toBe(pdf.byteLength);
    expect(documentUploadIsSameOrigin(makeRequest())).toBe(true);
    expect(documentUploadIsSameOrigin(makeRequest("https://evil.example"))).toBe(false);
    expect(documentUploadIsSameOrigin(new Request(dummyUrl, { method: "POST", body: pdf })))
      .toBe(false);
    expect(MAX_DOCUMENT_UPLOAD_BYTES).toBe(20 * 1024 * 1024);
  });

  it("never overwrites an existing filename", async () => {
    const provider = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    await expect(uploadDocumentToNextcloud("sop", "SOP Uji.pdf", pdf, config, provider as typeof fetch))
      .rejects.toMatchObject({ code: "FILE_EXISTS" });
    expect(provider).toHaveBeenCalledTimes(1);
    expect(provider.mock.calls[0][1].method).toBe("HEAD");
  });

  it("uploads to a fixed folder with conditional new-file semantics", async () => {
    const provider = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(new Response(null, { status: 201 }));
    const result = await uploadDocumentToNextcloud("sop", "SOP Uji.pdf", pdf, config,
      provider as typeof fetch);
    expect(result).toEqual({ filename: "SOP Uji.pdf", size: pdf.byteLength });
    expect(provider.mock.calls.map(call => call[1].method)).toEqual(["HEAD", "PUT"]);
    const [url, put] = provider.mock.calls[1] as [URL, RequestInit];
    expect(url.href).toContain("%5B%20JUSTCTIS-HUB%20%5D");
    expect(url.href).toContain("/Dokumen%20Internal/SOP/SOP%20Uji.pdf");
    expect(put.headers).toMatchObject({ "If-None-Match": "*" });
    expect(url.href).not.toContain(config.NEXTCLOUD_APP_PASSWORD!);
  });

  it("refuses provider duplicate races with an HTTP 412 response", async () => {
    const provider = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(new Response(null, { status: 412 }));
    await expect(uploadDocumentToNextcloud("sop", "SOP Uji.pdf", pdf, config,
      provider as typeof fetch)).rejects.toMatchObject({ code: "FILE_EXISTS" });
  });
});
