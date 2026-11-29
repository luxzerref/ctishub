import { ctisLabelOptions } from "@/modules/stakeholders/ctis-labeling";

/**
 * All values are aggregate counts. Never send individual stakeholder records
 * to the dashboard. Null year means no implementation start date.
 */
export type DashboardYearCategoryStatusRow = {
  year: number | null;
  category_code: string | null;
  status: string;
  count: number;
};

export type DashboardYearCompositionMode = "iiv" | "ctis";

export type DashboardYearClassificationInput = {
  implementedAt: Date | null;
  sectorId: string | null;
  ctisLabelCode: string | null;
  status: string;
  count: number;
};

/** One DB groupBy supplies both independent breakdowns without guessing an IIV sector from CTIS labels. */
export function groupDashboardYearClassifications(
  rows: readonly DashboardYearClassificationInput[],
): {
  by_sector: DashboardYearCategoryStatusRow[];
  by_ctis_label: DashboardYearCategoryStatusRow[];
} {
  const sectors = new Map<string, DashboardYearCategoryStatusRow>();
  const labels = new Map<string, DashboardYearCategoryStatusRow>();

  function add(
    target: Map<string, DashboardYearCategoryStatusRow>,
    year: number | null,
    code: string | null,
    status: string,
    count: number,
  ) {
    const key = JSON.stringify([year, code, status]);
    const existing = target.get(key);
    if (existing) existing.count += count;
    else target.set(key, { year, category_code: code, status, count });
  }

  for (const row of rows) {
    const year = row.implementedAt?.getUTCFullYear() ?? null;
    add(sectors, year, row.sectorId, row.status, row.count);
    add(labels, year, row.ctisLabelCode, row.status, row.count);
  }

  function sorted(target: Map<string, DashboardYearCategoryStatusRow>) {
    return [...target.values()].sort((a, b) =>
      (a.year ?? Number.POSITIVE_INFINITY) - (b.year ?? Number.POSITIVE_INFINITY) ||
      (a.category_code ?? "\uffff").localeCompare(b.category_code ?? "\uffff") ||
      a.status.localeCompare(b.status));
  }

  return { by_sector: sorted(sectors), by_ctis_label: sorted(labels) };
}

export type DashboardYearCompositionCategory = {
  code: string | null;
  name: string;
  count: number;
};
export type DashboardYearCompositionColumn = {
  year: number;
  total: number;
  segments: DashboardYearCompositionCategory[];
};
export type DashboardYearComposition = {
  years: DashboardYearCompositionColumn[];
  categories: DashboardYearCompositionCategory[];
  missingYearCount: number;
  countedInYears: number;
};

/**
 * Filtered client view only: status checkboxes and visibility options do not
 * mutate/re-query the API totals. Missing dates never become a fake year.
 */
export function buildDashboardYearComposition({
  mode, bySector, byLabel, sectors, selectedStatuses, showUnassigned, showZero,
}: {
  mode: DashboardYearCompositionMode;
  bySector: readonly DashboardYearCategoryStatusRow[];
  byLabel: readonly DashboardYearCategoryStatusRow[];
  sectors: readonly { sector_id: string | null; sector_name: string }[];
  selectedStatuses: ReadonlySet<string>;
  showUnassigned: boolean;
  showZero: boolean;
}): DashboardYearComposition {
  const entries = mode === "iiv" ? bySector : byLabel;
  const knownCategoryPairs: Array<readonly [string | null, string]> =
    mode === "iiv"
      ? sectors.filter((sector) => sector.sector_id !== null)
        .map((sector): readonly [string, string] => [sector.sector_id!, sector.sector_name])
      : ctisLabelOptions.map((label): readonly [string, string] => [label.code, label.name]);
  const categoryNames = new Map<string | null, string>(knownCategoryPairs);
  const allYears = new Set<number>();
  const perYear = new Map<number, Map<string | null, number>>();
  const totalCategories = new Map<string | null, number>();
  let missingYearCount = 0;

  // Include only actual calendar years and non-negative integer aggregates.
  // Count dates independently of category visibility so missing-year reporting
  // remains consistent with the headline chart.
  for (const row of entries) {
    if (row.year !== null) allYears.add(row.year);
    if (!selectedStatuses.has(row.status) || row.count <= 0) continue;
    if (row.year === null) {
      missingYearCount += row.count;
      continue;
    }
    if (!showUnassigned && row.category_code === null) continue;
    let counts = perYear.get(row.year);
    if (!counts) {
      counts = new Map();
      perYear.set(row.year, counts);
    }
    counts.set(row.category_code, (counts.get(row.category_code) ?? 0) + row.count);
    totalCategories.set(row.category_code,
      (totalCategories.get(row.category_code) ?? 0) + row.count);
  }

  const knownCodes: Array<string | null> = [...categoryNames.keys()];
  for (const row of entries) {
    if (row.category_code !== null && !categoryNames.has(row.category_code)) {
      categoryNames.set(row.category_code, row.category_code);
      knownCodes.push(row.category_code);
    }
  }
  if (showUnassigned) {
    knownCodes.push(null);
    categoryNames.set(null, "Belum ditetapkan");
  }

  const categories = knownCodes.map((code) => ({
    code, name: code === null ? "Belum ditetapkan" : categoryNames.get(code) ?? code,
    count: totalCategories.get(code) ?? 0,
  })).filter((category) => showZero || category.count > 0);
  const yearValues = [...allYears].sort((a, b) => a - b);
  const years = yearValues.map((year) => {
    const counts = perYear.get(year);
    const segments = categories.map((category) => ({
      ...category,
      count: counts?.get(category.code) ?? 0,
    })).filter((category) => category.count > 0);
    return {
      year, total: segments.reduce((sum, row) => sum + row.count, 0),
      segments,
    };
  }).filter((column) => showZero || column.total > 0);

  return {
    years, categories, missingYearCount,
    countedInYears: years.reduce((sum, column) => sum + column.total, 0),
  };
}


/**
 * Cumulative achievement for an inclusive implementation-year period.
 *
 * A screenshot-style recap is NOT a stack of individual annual bars: first
 * restrict the cohort to the chosen year range, then sum stakeholder counts by
 * either their actual sector IIV or independently saved CTIS label.
 * The KPI includes valid dates whose category is blank, even if the chart
 * visibility toggle hides that uncategorized bar.
 */
export type DashboardPeriodAchievement = {
  total: number;
  categories: DashboardYearCompositionCategory[];
  unclassifiedCount: number;
  withoutYearCount: number;
};

export function buildDashboardPeriodAchievement({
  mode, bySector, byLabel, sectors, selectedStatuses, showUnassigned, showZero,
  yearFrom, yearTo, ctisLabels = ctisLabelOptions,
}: {
  mode: DashboardYearCompositionMode;
  bySector: readonly DashboardYearCategoryStatusRow[];
  byLabel: readonly DashboardYearCategoryStatusRow[];
  sectors: readonly { sector_id: string | null; sector_name: string }[];
  selectedStatuses: ReadonlySet<string>;
  showUnassigned: boolean;
  showZero: boolean;
  yearFrom: number;
  yearTo: number;
  ctisLabels?: readonly { code: string; name: string }[];
}): DashboardPeriodAchievement {
  const rows = mode === "iiv" ? bySector : byLabel;
  const labels = new Map<string, string>(
    mode === "iiv"
      ? sectors.filter((s) => s.sector_id !== null)
        .map((s): [string, string] => [s.sector_id!, s.sector_name])
      : ctisLabels.map((s): [string, string] => [s.code, s.name]),
  );
  const counts = new Map<string | null, number>();
  let total = 0;
  let withoutYearCount = 0;

  for (const row of rows) {
    if (!selectedStatuses.has(row.status)) continue;
    if (row.year === null) {
      withoutYearCount += row.count;
      continue;
    }
    if (row.year < yearFrom || row.year > yearTo) continue;
    total += row.count;
    counts.set(row.category_code, (counts.get(row.category_code) ?? 0) + row.count);
    // Unknown stored codes must not be dropped from the distribution.
    if (row.category_code !== null && !labels.has(row.category_code)) {
      labels.set(row.category_code, row.category_code);
    }
  }

  const categories: DashboardYearCompositionCategory[] = [
    ...[...labels].map(([code, name]) => ({
      code, name, count: counts.get(code) ?? 0,
    })),
    ...(showUnassigned ? [{
      code: null, name: "Belum ditetapkan", count: counts.get(null) ?? 0,
    }] : []),
  ].filter((row) => showZero || row.count > 0)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "id-ID"));

  return {
    total,
    categories,
    unclassifiedCount: counts.get(null) ?? 0,
    withoutYearCount,
  };
}
