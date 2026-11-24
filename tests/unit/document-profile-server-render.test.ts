import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const page = readFileSync("src/app/documents/detail/page.tsx", "utf8");
const profile = readFileSync("src/components/documents/document-detail.tsx", "utf8");
const preview = readFileSync("src/components/documents/document-pdf-preview.tsx", "utf8");
const service = readFileSync("src/modules/documents/detail-read.ts", "utf8");
const api = readFileSync("src/app/api/v1/documents/profile/route.ts", "utf8");

describe("Metadata first paint is independent of the slow PDF preview", () => {
  it("server-rendered detail uses DB record and category permissions", () => {
    expect(page).toContain("await getDocumentDetailFromDatabase(folder, file");
    expect(page).toContain("initialFile={initialFile}");
    expect(page).toContain("initialMetadataEnabled={metadataEnabled}");
    expect(page).toContain('requireServerPermission("documents:read")');
  });
  it("does not wait for a full Nextcloud folder listing on entry or save", () => {
    expect(profile).not.toContain("Memuat informasi dokumen Nextcloud");
    expect(profile).not.toContain("/api/v1/documents/nextcloud?folder=");
    expect(profile).toContain("/api/v1/documents/profile?folder=");
    expect(profile).toContain("const [file, setFile] = useState<ListedFile | null>(initialFile)");
    expect(profile).toContain("if (reload === 0) return;");
    expect(profile).toContain("<DocumentPdfPreview");
    expect(service).not.toContain("listDocumentsFromNextcloud");
    expect(api).not.toContain("listDocumentsFromNextcloud");
  });
  it("owns its loading/retry only in the PDF component", () => {
    expect(preview).toContain('setPreview({ status: "loading"');
    expect(preview).toContain("Coba Lagi");
    expect(preview).toContain('credentials: "same-origin"');
    expect(preview).toContain("URL.revokeObjectURL(blobUrl)");
  });
});
