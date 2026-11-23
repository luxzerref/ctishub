import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const styles = readFileSync("src/app/globals.css", "utf8");
const actions = readFileSync("src/components/documents/document-file-actions.tsx", "utf8");
const manager = readFileSync("src/components/documents/document-file-manager.tsx", "utf8");
const archiveRequest = readFileSync("src/modules/documents/archive-request.ts", "utf8");

describe("Pusat Dokumen: aligned, theme-adaptive action controls", () => {
  it("retains consistent actions and icon hooks", () => {
    expect(manager).toContain("documents-register-button");
    expect(manager).toContain("<DocumentFileActions");
    expect(actions).toContain("documents-download-button");
    expect(actions).toContain("documents-archive-button");
    expect(actions).toContain('<Icon name="download" />');
    expect(actions).toContain('<Icon name="trash" />');
    expect(actions).toContain("makeDocumentArchiveRequest(folderKey, file, confirmation)");
    expect(archiveRequest).toContain("confirm: confirmation");
    expect(archiveRequest).toContain("expected_revision: file.registry?.revision ?? null");
  });
  it("keeps rows horizontal and uses theme accent with visible text on hover", () => {
    expect(styles).toContain(".documents-row-actions .action-button.secondary:hover:not(:disabled)");
    expect(styles).toContain(".documents-row-actions .documents-download-button:hover");
    expect(styles).toContain(".documents-row-actions .documents-archive-button:hover:not(:disabled)");
    expect(styles).toContain("color:var(--ink);");
    expect(styles).toContain("background:var(--menu-accent);");
    expect(styles).toContain("flex-wrap:nowrap;");
    expect(styles).toContain("color:#14231b;");
  });
});
