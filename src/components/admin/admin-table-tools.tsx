"use client";

import { Icon } from "@/components/ui/icon";

export type AdminTableDirection = "asc" | "desc";
export type AdminTableOption = { value: string; label: string };

export type AdminTableSelection<T> = {
  search: string;
  searchText: (row: T) => string;
  filter: string;
  matchesFilter: (row: T, filter: string) => boolean;
  sort: string;
  direction: AdminTableDirection;
  comparators: Record<string, (first: T, second: T) => number>;
};

export function compareAdminText(first: string, second: string): number {
  return first.localeCompare(second, "id", { numeric: true, sensitivity: "base" });
}

/** Filter and sort only the records the authenticated API has already returned. */
export function selectAdminTableRows<T>(rows: readonly T[], options: AdminTableSelection<T>): T[] {
  const needle = options.search.trim().toLocaleLowerCase("id-ID");
  const compare = options.comparators[options.sort];
  const direction = options.direction === "desc" ? -1 : 1;

  return rows
    .map((row, index) => ({ row, index }))
    .filter(({ row }) =>
      (!needle || options.searchText(row).toLocaleLowerCase("id-ID").includes(needle)) &&
      options.matchesFilter(row, options.filter),
    )
    .sort((a, b) =>
      (compare ? compare(a.row, b.row) * direction : 0) || (a.index - b.index),
    )
    .map(({ row }) => row);
}

type ToolbarProps = {
  title: string;
  search: string;
  onSearch: (value: string) => void;
  filter: string;
  onFilter: (value: string) => void;
  filters: readonly AdminTableOption[];
  sort: string;
  onSort: (value: string) => void;
  sorts: readonly AdminTableOption[];
  direction: AdminTableDirection;
  onDirection: (value: AdminTableDirection) => void;
  total: number;
  visible: number;
};

export function AdminTableToolbar({
  title, search, onSearch, filter, onFilter, filters,
  sort, onSort, sorts, direction, onDirection, total, visible,
}: ToolbarProps) {
  return (
    <div aria-label={`Pencarian dan filter ${title}`} className="admin-table-tools" role="group">
      <label className="admin-table-tool admin-search-tool">
        <span>Cari</span>
        <div className="admin-tool-search">
          <Icon name="search" />
          <input
            aria-label={`Cari ${title}`}
            maxLength={160}
            onChange={(event) => onSearch(event.target.value)}
            placeholder={`Cari ${title.toLowerCase()}...`}
            type="search"
            value={search}
          />
        </div>
      </label>

      <label className="admin-table-tool admin-filter-tool">
        <span>Filter</span>
        <select aria-label={`Filter ${title}`} onChange={(event) => onFilter(event.target.value)} value={filter}>
          {filters.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
      </label>

      <label className="admin-table-tool admin-sort-tool">
        <span>Urutkan</span>
        <select aria-label={`Urutkan ${title}`} onChange={(event) => onSort(event.target.value)} value={sort}>
          {sorts.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
      </label>

      <button
        aria-label={direction === "asc" ? `Urutan ${title} naik, ubah ke turun` : `Urutan ${title} turun, ubah ke naik`}
        className="admin-sort-direction"
        onClick={() => onDirection(direction === "asc" ? "desc" : "asc")}
        title={direction === "asc" ? "Urutan naik" : "Urutan turun"}
        type="button"
      >
        <span aria-hidden="true">{direction === "asc" ? "↑" : "↓"}</span>
        {direction === "asc" ? "Naik" : "Turun"}
      </button>
      <span aria-live="polite" className="admin-table-result-count">
        {visible} dari {total} data
      </span>
    </div>
  );
}

export const adminStatusFilters: readonly AdminTableOption[] = [
  { value: "all", label: "Semua status" },
  { value: "active", label: "Aktif" },
  { value: "inactive", label: "Nonaktif" },
];

export function matchesAdminStatus(isActive: boolean, filter: string): boolean {
  return filter === "all" ||
    (filter === "active" && isActive) ||
    (filter === "inactive" && !isActive);
}
