import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  AdminTableToolbar,
  adminStatusFilters,
  compareAdminText,
  matchesAdminStatus,
  selectAdminTableRows,
} from "@/components/admin/admin-table-tools";

type Record = { id: string; code: string; name: string; isActive: boolean; count: number };
const rows: readonly Record[] = [
  { id: "1", code: "SKT010", name: "Pangan", isActive: true, count: 2 },
  { id: "2", code: "SKT002", name: "Kesehatan", isActive: false, count: 0 },
  { id: "3", code: "SKT001", name: "TIK", isActive: true, count: 0 },
  { id: "4", code: "SKT003", name: "Keuangan", isActive: true, count: 0 },
];

function select(
  overrides: Partial<Parameters<typeof selectAdminTableRows<Record>>[1]> = {},
): Record[] {
  return selectAdminTableRows(rows, {
    search: "",
    searchText: (row) => [row.code, row.name].join(" "),
    filter: "all",
    matchesFilter: (row, filter) => matchesAdminStatus(row.isActive, filter),
    sort: "code",
    direction: "asc",
    comparators: {
      code: (a, b) => compareAdminText(a.code, b.code),
      name: (a, b) => compareAdminText(a.name, b.name),
      used: (a, b) => a.count - b.count,
    },
    ...overrides,
  });
}

describe("reusable administration table search / filter / sort", () => {
  it("sorts sector codes naturally and does not mutate API source data", () => {
    expect(select().map((item) => item.code)).toEqual(["SKT001", "SKT002", "SKT003", "SKT010"]);
    expect(rows[0].code).toBe("SKT010");
  });

  it("searches across code/name with trimming and case-insensitive matching", () => {
    expect(select({ search: "  keseHAtan " }).map((item) => item.code)).toEqual(["SKT002"]);
    expect(select({ search: "skt00" }).map((item) => item.code)).toEqual(["SKT001", "SKT002", "SKT003"]);
  });

  it("filters active and inactive rows without deleting or hiding data in the API", () => {
    expect(select({ filter: "active" })).toHaveLength(3);
    expect(select({ filter: "inactive" }).map((item) => item.code)).toEqual(["SKT002"]);
    expect(select({ filter: "all" })).toHaveLength(rows.length);
  });

  it("switches ascending/descending and sorts numeric counts stably", () => {
    expect(select({ direction: "desc" }).map((item) => item.code)).toEqual(["SKT010", "SKT003", "SKT002", "SKT001"]);
    expect(select({ sort: "used" }).map((item) => item.id)).toEqual(["2", "3", "4", "1"]);
  });

  it("combines search and filter before ordering", () => {
    expect(select({ search: "SKT00", filter: "active", sort: "name" })
      .map((item) => item.name)).toEqual(["Keuangan", "TIK"]);
  });

  it("supports custom entity-type filters for Audit Log records", () => {
    const audit = [
      { action: "administration.sector.deleted", entityType: "sector" },
      { action: "administration.user.created", entityType: "user" },
      { action: "administration.role.updated", entityType: "role" },
    ];
    const selected = selectAdminTableRows(audit, {
      search: "administration",
      searchText: (row) => row.action,
      filter: "sector",
      matchesFilter: (row, filter) => filter === "all" || filter === row.entityType,
      sort: "action", direction: "asc",
      comparators: { action: (a, b) => compareAdminText(a.action, b.action) },
    });
    expect(selected).toEqual([audit[0]]);
  });

  it("renders accessible controls, result count, and keyboard-sort button", () => {
    const html = renderToStaticMarkup(createElement(AdminTableToolbar, {
      title: "sektor", search: "", onSearch: () => undefined,
      filter: "all", onFilter: () => undefined, filters: adminStatusFilters,
      sort: "code", onSort: () => undefined,
      sorts: [{ value: "code", label: "Kode sektor" }],
      direction: "asc", onDirection: () => undefined,
      total: 4, visible: 3,
    }));
    for (const term of ["Cari sektor", "Filter sektor", "Urutkan sektor", "Naik", "3 dari 4 data"]) {
      expect(html).toContain(term);
    }
    expect(html).toContain('type="search"');
    expect(html).toContain('type="button"');
  });
});
