import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(resolve("src/components/stakeholders/stakeholder-list.tsx"), "utf8");

describe("Stakeholder table visible columns", () => {
  it("provides accessible column selection while keeping identifier and actions visible", () => {
    expect(source).toContain('<details className="stakeholder-column-chooser">');
    expect(source).toContain('aria-label="Pilih kolom tabel stakeholder"');
    expect(source).toContain("checked={visibleColumns.has(id)}");
    expect(source).toContain("toggleColumn(id)");
    for (const label of ["sector", "pic", "whitelist", "submitted", "implemented", "status", "nda"]) {
      expect(source).toContain(`id: "${label}"`);
      expect(source).toContain(`visibleColumns.has("${label}")`);
    }
    expect(source).toContain('scope="col">#</th>');
    expect(source).toContain("{(page - 1) * pageSize + index + 1}");
    expect(source).toContain("getStakeholderDisplayParts(name, legalName)");
    expect(source).not.toContain("stakeholder-code");
    expect(source).toContain('scope="col">Aksi</th>');
    expect(source).toContain("Tampilkan semua");
  });

  it("uses a compact default and sorts by implementation date without exposing codes", () => {
    expect(source).toContain('"sector", "organization", "implemented", "status"');
    expect(source).toContain('useState<StakeholderSortField>("implemented_at")');
    expect(source).toContain('setSort("implemented_at")');
    expect(source).not.toContain('setSort("code")');
    expect(source).toContain('setOrder("desc")');
    expect(source).toContain("new Set(defaultVisibleColumns)");
    expect(source).toContain("new Set(selectableColumns.map(({ id }) => id))");
    expect(source).toContain("query.set(\"stakeholder_status\", status)");
    expect(source).toContain('scope="col">#</th>');
    expect(source).toContain("{(page - 1) * pageSize + index + 1}");
    expect(source).not.toContain("<td>{stakeholder.stakeholder_code}</td>");
    expect(source).not.toContain('id: "code"');
  });

  it("offers 20, 50 and 100 stakeholders per page and resets pagination on change", () => {
    expect(source).toContain("const pageSizeOptions = [20, 50, 100] as const;");
    expect(source).toContain("useState<StakeholderPageSize>(20)");
    expect(source).toContain('aria-label="Jumlah stakeholder per halaman"');
    expect(source).toContain("page_size: String(pageSize)");
    expect(source).toContain("setPageSize(size as StakeholderPageSize)");
    expect(source).toContain("setPage(1)");
    expect(source).toContain("page, pageSize, search");
    expect(source).toContain("Math.ceil(result.meta.total / pageSize)");
    expect(source).toContain("{(page - 1) * pageSize + index + 1}");
    expect(source).toContain("Math.min(page * pageSize, result.meta.total)");
    expect(source).toContain('useState<StakeholderSortField>("implemented_at")');
  });

  it("keeps the implementation sort available in the table, card view and filter panel", () => {
    expect(source).toContain('useState<"asc" | "desc">("desc")');
    expect(source).toContain('setSortField("implemented_at")');
    expect(source).toContain('aria-sort={sort === "implemented_at"');
    expect(source).toContain("Tahun implementasi · terbaru");
    expect(source).toContain("stakeholder-filter-grid");
    expect(source).toContain('["active", "in_progress", "queued", "interested", "expired"]');
    expect(source).toContain("count(\"active\") / statusTotal");
    expect(source).toContain("stakeholderStatuses.reduce");
  });

  it("does not use hidden columns for authorization or change the server query", () => {
    expect(source).toContain("stakeholder.ip_access_restricted");
    expect(source).toContain("Memerlukan permission stakeholder-ip:read");
    expect(source).toContain('query.set("sector_id", sectorId)');
    expect(source).toContain('query.set("stakeholder_status", status)');
    expect(source).toContain('query.set("nda_validity", ndaStatus)');
    expect(source).not.toContain('query.set("nda_status", ndaStatus)');
    expect(source).toContain('result.access.nda && visibleColumns.has("nda")');
    const load = source.slice(source.indexOf("const load = useCallback"), source.indexOf("const totalPages"));
    expect(load).toContain('query.set("nda_validity", ndaStatus)');
    expect(load).not.toContain("visibleColumns");
  });
});
