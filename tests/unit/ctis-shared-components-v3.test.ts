import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { CtisIconButton, CtisIconLink } from "@/components/ui/ctis-actions";
import { CtisPagination, paginationPageNumbers } from "@/components/ui/ctis-pagination";
import { CtisRowActions } from "@/components/ui/ctis-row-actions";
import { CtisNotice, type CtisNoticeTone } from "@/components/ui/ctis-notice";

describe("V3 shared operational components", () => {
  it("renders icon links as navigable, labeled links", () => {
    const html = renderToStaticMarkup(createElement(CtisIconLink, { label: "Lihat contoh", href: "/activities/demo?edit=true", icon: "eye" }));
    expect(html).toContain('href="/activities/demo?edit=true"');
    expect(html).toContain('aria-label="Lihat contoh"');
    expect(html).toContain('title="Lihat contoh"');
    expect(html).toContain("ctis-action--view");
  });
  it("keeps archive amber with its own icon and preserves disabled state", () => {
    const html = renderToStaticMarkup(createElement(CtisRowActions, {
      label: "Aksi demo" } as Parameters<typeof CtisRowActions>[0], createElement(CtisIconButton, {
        label: "Arsipkan demo", tooltip: "Bukan hapus permanen", intent: "archive", icon: "archive", disabled: true,
      }),
    }));
    expect(html).toContain('role="group"');
    expect(html).toContain('aria-label="Aksi demo"');
    expect(html).toContain('title="Bukan hapus permanen"');
    expect(html).toContain("ctis-action--archive");
    expect(html).not.toContain("ctis-action--danger");
    expect(html).toContain("disabled");
  });
  it("bounds pagination, includes first and last, and removes duplicates", () => {
    expect(paginationPageNumbers(1, 1)).toEqual([1]);
    expect(paginationPageNumbers(1, 10)).toEqual([1, 2, 10]);
    expect(paginationPageNumbers(50, 100)).toEqual([1, 49, 50, 51, 100]);
    expect(paginationPageNumbers(10, 9)).toEqual([1, 8, 9]);
  });
  it("announces selected page and retains parent-owned state", () => {
    const onPageChange = vi.fn();
    const html = renderToStaticMarkup(createElement(CtisPagination, { label: "Halaman data", page: 1, totalPages: 1, onPageChange, summary: "1 data" }));
    expect(html).toContain('aria-current="page"');
    expect(html).toContain("1 data");
    expect(html).toContain("Halaman sebelumnya");
    expect(html).toContain("Halaman berikutnya");
    expect((html.match(/disabled=""/g) ?? [])).toHaveLength(2);
    expect(onPageChange).not.toHaveBeenCalled();
  });
  it.each(["success", "warning", "error", "info"] as CtisNoticeTone[])("uses readable semantics for %s feedback", tone => {
    const html = renderToStaticMarkup(createElement(CtisNotice, { tone } as Parameters<typeof CtisNotice>[0], "Pesan uji"));
    expect(html).toContain("ctis-notice--" + tone);
    expect(html).toContain(tone === "error" ? 'role="alert"' : 'role="status"');
    expect(html).toContain("Pesan uji");
  });
  it("adopts the shared components without transferring permission or data state", () => {
    for (const path of ["stakeholders/stakeholder-list.tsx", "activities/activity-list.tsx", "infrastructure/vm-inventory.tsx"]) {
      const src = readFileSync("src/components/" + path, "utf8");
      expect(src).toContain("<CtisTableView");
      expect(src).toContain("<CtisRowActions");
      expect(src).toContain("<CtisPagination");
      expect(src).toContain("<CtisNotice");
      expect(src).toContain("canArchive");
      expect(src).toContain("canRestore");
      expect(src).toContain("onPageChange={setPage}");
      expect(src).toContain("bukan hapus permanen");
    }
    const migration = readFileSync("src/components/admin/spreadsheet-migration-center.tsx", "utf8");
    expect(migration).toContain('intent="import"');
    expect(migration).toContain('busy={busy === "import"}');
    expect(migration).toContain("report.invalid !== 0 || !approvedToken");
  });
});
