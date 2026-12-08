import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(path, "utf8");

describe("JUSTCTIS Light Mode and mobile regressions (QA screenshots)", () => {
  const css = read("src/app/globals.css");

  it("replaces dark legacy NDA surfaces with theme tokens, visible labels and the shared save button", () => {
    const related = read("src/components/stakeholders/stakeholder-related-forms.tsx");
    expect(related).toContain('className="stakeholder-related-form ctis-inline-form"');
    expect(related).toContain('className="form-grid ctis-form-layout"');
    expect(related).toContain('<CtisButton intent="save"');
    expect(related).toContain("busy={saving}");
    expect(related).toContain("onSubmit={submit}");
    expect(related).toContain('name="nda_number"');
    expect(related).toContain('name="signed_at"');
    expect(related).toContain('name="effective_at"');
    expect(related).toContain('name="expires_at"');
    expect(css).toContain("JUSTCTIS UI V2.2 — Light Mode contrast");
    expect(css).toContain(".stakeholder-related-form.ctis-inline-form");
    expect(css).toContain("background:var(--panel)");
    expect(css).toContain("color:var(--ink)");
    expect(css).toContain("border-left:3px solid var(--menu-accent)");
    expect(css).toContain(".stakeholder-record-card");
    expect(css).toContain(".stakeholder-approval-list li");
  });

  it("keeps Save, Edit, Activate, Deactivate and Delete semantically colored in admin tables", () => {
    const sector = read("src/components/admin/sector-management.tsx");
    const options = read("src/components/admin/reference-management.tsx");
    for (const src of [sector, options]) {
      expect(src).toContain('<CtisButton intent="edit"');
      expect(src).toContain('intent={');
      expect(src).toContain('"archive" : "save"');
      expect(src).toContain('<CtisButton intent="danger"');
      expect(src).toContain('className="admin-delete-button"');
      expect(src).toContain("onClick={() => void remove(");
      expect(src).toContain("ctis-mobile-card-table");
      expect(src).toContain('data-label="Tindakan"');
    }
    expect(css).toContain(".ctis-action--danger.admin-delete-button");
    expect(css).toContain("background:var(--ctis-danger-bg)");
    expect(css).toContain("color:var(--ctis-danger-fg)");
  });

  it("preserves labeled cards as an optional view of stakeholder and document tables", () => {
    const stakeholder = read("src/components/stakeholders/stakeholder-list.tsx");
    const documents = read("src/components/documents/document-file-manager.tsx");
    for (const source of [stakeholder, documents]) {
      expect(source).toContain("ctis-mobile-card-table");
      expect(source).toContain("ctis-mobile-table-wrap");
      expect(source).toContain('data-label="Aksi"');
    }
    for (const label of ["Stakeholder", "Sektor", "Tahun implementasi", "Status"]) {
      expect(stakeholder).toContain(`data-label="${label}"`);
    }
    for (const label of ["Nama file", "Jenis", "Ukuran", "Diubah"]) {
      expect(documents).toContain(`data-label="${label}"`);
    }
    expect(css).toContain(".ctis-mobile-card-table tbody tr>td[data-label]::before");
    expect(css).toContain("content:attr(data-label)");
    expect(css).toContain("min-width:0");
  });

  it("defaults to the original table and lets all converted lists select cards without duplicating rows", () => {
    const view = read("src/components/ui/ctis-table-view.tsx");
    expect(view).toContain('aria-pressed={view === "table"}');
    expect(view).toContain('aria-pressed={view === "card"}');
    expect(view).toContain('onViewChange("table")');
    expect(view).toContain('onViewChange("card")');
    expect(view).toContain("data-table-view={view}");
    expect(view).toContain("{children}");
    for (const path of [
      "src/components/stakeholders/stakeholder-list.tsx",
      "src/components/documents/document-file-manager.tsx",
      "src/components/admin/sector-management.tsx",
      "src/components/admin/reference-management.tsx",
      "src/components/infrastructure/vm-inventory.tsx",
      "src/components/activities/activity-list.tsx",
    ]) {
      const source = read(path);
      expect(source).toContain('useState<CtisTableViewMode>("table")');
      expect(source).toContain("view={tableView} onViewChange={setTableView}");
      expect(source).toContain("</CtisTableView>");
      expect(source.match(/<table\b/g)).toHaveLength(1);
    }
    expect(css).toContain('.table-wrap[data-table-view="table"]{');
    expect(css).toContain("overflow-x:auto;overscroll-behavior-inline:contain");
    expect(css).toContain('[data-table-view="card"] .ctis-mobile-card-table thead{display:none;}');
    const cardSelectors = css.split("\n").filter(line => line.includes(".ctis-mobile-card-table"));
    expect(cardSelectors.length).toBeGreaterThan(0);
    expect(cardSelectors.every(line => line.includes('[data-table-view="card"]'))).toBe(true);
    expect(read("src/components/stakeholders/stakeholder-list.tsx")).toContain('aria-label="Urutkan stakeholder"');
  });

  it("replaces cramped document tree with accessible folder selection at narrow widths", () => {
    const manager = read("src/components/documents/document-file-manager.tsx");
    expect(manager).toContain("documents-mobile-folder-select");
    expect(manager).toContain('aria-label="Pilih folder dokumen"');
    expect(manager).toContain("<optgroup");
    expect(manager).toContain("setSelected(event.target.value)");
    expect(manager).toContain('<CtisButton intent="view"');
    expect(manager).toContain('<CtisButton intent="import"');
    expect(manager).toContain('<CtisNavLink intent="view" icon="eye" className="documents-view-button"');
    expect(read("src/components/ui/ctis-actions.tsx")).toContain('`ctis-action--${intent}`');
    expect(css).toContain(".documents-mobile-folder-select{display:none;");
    expect(css).toContain(".documents-tree{display:none;");
  });

  it("keeps the full activity list outside the fixed-height dashboard panel and preserves both views", () => {
    const list = read("src/components/activities/activity-list.tsx");
    const dashboard = read("src/components/dashboard/visual-preview.tsx");
    expect(list).toContain('className="panel activity-list-panel"');
    expect(list).not.toContain('className="panel activity-panel"');
    expect(dashboard).toContain('className="panel activity-panel"');
    expect(css).toContain(".activity-list-panel{height:auto;min-height:0}");
    expect(css).toContain('.activity-list-panel,.vm-inventory-panel) [data-table-view="card"]');
    expect(css).toContain(".map-panel,.activity-panel,.team-panel{height:266px}");
    expect(list).toContain("<CtisTableView");
    expect(list).toContain("<CtisPagination");
  });

  it("contains seven-day calendar scrolling and preserves month/week navigation", () => {
    const calendar = read("src/components/activities/activity-calendar.tsx");
    expect(calendar).toContain('className="activity-calendar-scroll" role="region" tabIndex={0}');
    expect(calendar).toContain('className="activity-calendar-scroll-hint"');
    expect(calendar).toContain("Geser ke samping untuk melihat hari lainnya.");
    expect(calendar).toContain('setView("month")');
    expect(calendar).toContain('setView("week")');
    expect(calendar).toContain('<CtisButton intent="view" icon="clock"');
    expect(calendar).toContain("eventCoversDate(activity, date)");
    expect(css).toContain(".activity-calendar-scroll");
    expect(css).toContain("overflow-x:auto");
    expect(css).toContain("grid-template-columns:repeat(7,minmax(105px,1fr))");
  });

  it("preserves Light/Dark support and avoids repainting domain statuses", () => {
    expect(css).toContain(':root[data-theme="light"]');
    expect(css).toContain(':root[data-theme="dark"]');
    expect(css).toContain("--ctis-danger-fg");
    expect(css).toContain("prefers-reduced-motion");
    expect(css).toContain(".activity-calendar-event.activity-status-completed");
    expect(css).toContain("color:var(--ink)");
  });
});
