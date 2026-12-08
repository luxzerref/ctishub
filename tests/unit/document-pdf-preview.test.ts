import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const component = readFileSync("src/components/documents/document-pdf-preview.tsx", "utf8");
const detail = readFileSync("src/components/documents/document-detail.tsx", "utf8");
const manager = readFileSync("src/components/documents/document-file-manager.tsx", "utf8");

describe("Standalone Nextcloud PDF viewer", () => {
  it("fetches from authenticated CTIS proxy independently from metadata loading", () => {
    expect(component).toContain('documentFileUrl(folderKey, fileName, "preview", documentId)');
    expect(component).toContain('credentials: "same-origin"');
    expect(component).toContain('setPreview({ status: "loading"');
    expect(component).toContain('setPreview({ status: "error"');
    expect(component).toContain("URL.createObjectURL(pdf)");
    expect(component).toContain("URL.revokeObjectURL(blobUrl)");
    expect(component).toContain("controller.abort()");
    expect(component).toContain("Coba Lagi");
    expect(detail).toContain("<DocumentPdfPreview");
    expect(detail).toContain("Metadata Dokumen"); // Metadata pane remains separate
  });
  it("does not synchronously request PDF bytes while loading the file manager", () => {
    expect(manager).not.toContain('documentFileUrl(');
    expect(manager).toContain("documents-index-state");
    expect(manager).toContain("syncFolder()");
  });
});
