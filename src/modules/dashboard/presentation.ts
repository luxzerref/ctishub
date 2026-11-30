import { unassignedSectorFilter } from "@/modules/stakeholders/contract";

export type DashboardSectorRow = {
  sector_id: string | null;
  sector_code: string;
  sector_name: string;
  count: number;
  badge_tone?: string | null;
};

export type DashboardSectorOption = {
  sector_id: string | null;
  sector_name: string;
};

export type DashboardVisibility = {
  showUnassigned: boolean;
  showZero: boolean;
};

/** A hidden bucket stays in the API and totals; these helpers only shape the view. */
export function isUnassignedDashboardSector(
  sector: DashboardSectorOption,
): boolean {
  return sector.sector_id === null ||
    sector.sector_name.trim().toLocaleLowerCase("id-ID") === "belum ditetapkan";
}

export function visibleDashboardSectors(
  sectors: readonly DashboardSectorRow[],
  visibility: DashboardVisibility,
): DashboardSectorRow[] {
  return sectors.filter((sector) =>
    Boolean(sector.sector_name.trim()) &&
    (visibility.showUnassigned || !isUnassignedDashboardSector(sector)) &&
    (visibility.showZero || sector.count > 0),
  );
}

export function visibleDashboardSectorOptions(
  options: readonly DashboardSectorOption[],
  sectors: readonly DashboardSectorRow[],
  visibility: DashboardVisibility,
  selectedSectorId = "",
): DashboardSectorOption[] {
  const counts = new Map(sectors.map((sector) => [
    sector.sector_id ?? unassignedSectorFilter, sector.count,
  ]));
  return options.filter((sector) =>
    Boolean(sector.sector_name.trim()) &&
    (visibility.showUnassigned || !isUnassignedDashboardSector(sector)) &&
    (visibility.showZero ||
      (counts.get(sector.sector_id ?? unassignedSectorFilter) ?? 0) > 0 ||
      (Boolean(selectedSectorId) && (sector.sector_id ?? unassignedSectorFilter) === selectedSectorId)),
  );
}

export function visibleDashboardSectorStatusRows(
  sectors: readonly DashboardSectorRow[],
  bySectorAndStatus: ReadonlyMap<string, number>,
  status: string,
  showZero: boolean,
): Array<DashboardSectorRow & { statusCount: number }> {
  return sectors
    .map((sector) => ({
      ...sector,
      statusCount: bySectorAndStatus.get(
        `${sector.sector_id ?? unassignedSectorFilter}:${status}`,
      ) ?? 0,
    }))
    .filter((sector) => showZero || sector.statusCount > 0);
}

/** Status view selection must not change the API headline totals. */
export function selectedDashboardStatusCount(
  statusCounts: ReadonlyMap<string, number>,
  selectedStatuses: readonly string[],
): number {
  return selectedStatuses.reduce((total, status) => total + (statusCounts.get(status) ?? 0), 0);
}

export function visibleDashboardStatusItems<T extends { status: string }>(
  items: readonly T[],
  selectedStatuses: ReadonlySet<string>,
  statusCounts: ReadonlyMap<string, number>,
  showZero: boolean,
): T[] {
  return items.filter(({ status }) =>
    selectedStatuses.has(status) && (showZero || (statusCounts.get(status) ?? 0) > 0));
}
