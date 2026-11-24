import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const styles = readFileSync("src/app/globals.css", "utf8");
const actions = readFileSync("src/components/documents/document-file-actions.tsx", "utf8");
const manager = readFileSync("src/components/documents/document-file-manager.tsx", "utf8");
const detail = readFileSync("src/components/documents/document-detail.tsx", "utf8");
const archiveRequest = readFileSync("src/modules/documents/archive-request.ts", "utf8");

describe("Pusat Dokumen: dedicated detail page and theme-adaptive actions", () => {
  it("keeps only Lihat in the table and download/archive inside detail", () => {
    expect(manager).toContain("documents-view-button");
    expect(manager).not.toContain("<DocumentFileActions");
    expect(detail).toContain("<DocumentFileActions");
    expect(detail).toContain("<DocumentRegistryEditor");
    expect(actions).toContain("documents-download-button");
    expect(actions).toContain("documents-archive-button");
    expect(actions).toContain('<Icon name="download" />');
    expect(actions).toContain('<Icon name="trash" />');
    expect(actions).toContain("makeDocumentArchiveRequest(folderKey, file, confirmation)");
    expect(archiveRequest).toContain("confirm: confirmation");
    expect(archiveRequest).toContain("expected_revision: file.registry?.revision ?? null");
  });
  it("preserves readable theme contrast, including hover", () => {
    expect(styles).toContain(".documents-table .documents-view-button:hover");
    expect(styles).toContain(".document-profile-header-actions .action-button.secondary:hover:not(:disabled)");
    expect(styles).toContain(".document-profile-header-actions .documents-download-button:hover");
    expect(styles).toContain("color:var(--ink)");
    expect(styles).toContain("background:var(--menu-accent)");
  });
});
