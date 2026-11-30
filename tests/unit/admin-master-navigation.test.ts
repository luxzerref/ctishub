import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("focused Master Data category navigation", () => {
  it("mounts only the selected category and resets category-specific state", () => {
    const console = readFileSync("src/components/admin/admin-console.tsx", "utf8");
    const reference = readFileSync("src/components/admin/reference-management.tsx", "utf8");
    expect(console).toContain("referenceCategories.map(item => (");
    expect(console).toContain("aria-pressed={masterSection === item.code}");
    expect(console).toContain("<ReferenceManagement key={masterSection} category={masterSection}");
    expect(reference).not.toContain("setCategory(");
    expect(reference).toContain('encodeURIComponent(category)');
  });
  it("uses a native modal for result messages with keyboard dismissal and theme styling", () => {
    const dialog = readFileSync("src/components/admin/admin-notice-dialog.tsx", "utf8");
    const css = readFileSync("src/app/globals.css", "utf8");
    expect(dialog).toContain("dialog.showModal()");
    expect(dialog).toContain("aria-labelledby={titleId}");
    expect(dialog).toContain("aria-describedby={messageId}");
    expect(dialog).toContain("onClose={onDismiss}");
    expect(css).toContain(".admin-notice-dialog::backdrop");
  });
});
