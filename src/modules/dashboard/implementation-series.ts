import { ctisLabelOptions } from "@/modules/stakeholders/ctis-labeling";

export type DashboardStatusCount = { status: string; count: number };
export type DashboardCtisLabelCount = {
  label_code: string | null;
  label_name: string;
  badge_tone?: string | null;
  count: number;
  by_status: DashboardStatusCount[];
};
export type DashboardImplementationYearCount = {
  year: number | null;
  count: number;
  by_status: DashboardStatusCount[];
};

type RawLabelStatus = { ctisLabelCode: string | null; status: string; count: number };
type RawImplementationDateStatus = { implementedAt: Date | null; status: string; count: number };

type Bucket = { count: number; byStatus: Map<string, number> };

function addBucket<K>(map: Map<K, Bucket>, key: K, status: string, count: number) {
  const bucket = map.get(key) ?? { count: 0, byStatus: new Map<string, number>() };
  bucket.count += count;
  bucket.byStatus.set(status, (bucket.byStatus.get(status) ?? 0) + count);
  map.set(key, bucket);
}

function toStatusCounts(bucket: Bucket | undefined): DashboardStatusCount[] {
  return [...(bucket?.byStatus ?? new Map<string, number>())]
    .map(([status, count]) => ({ status, count }))
    .sort((left, right) => left.status.localeCompare(right.status));
}

/**
 * Full distribution includes known labels with zero values and an unassigned
 * bucket. Zero values are controlled by dashboard presentation, never faked.
 */
export function groupDashboardCtisLabels(rows: readonly RawLabelStatus[], catalog: readonly { code: string; name: string; badgeTone?: string | null }[] = ctisLabelOptions): DashboardCtisLabelCount[] {
  const grouped = new Map<string | null, Bucket>();
  for (const row of rows) addBucket(grouped, row.ctisLabelCode, row.status, row.count);
  const knownCodes = new Set<string>(catalog.map(item => item.code));
  const codes: Array<{ code: string | null; name: string; badgeTone?: string | null }> = [
    ...catalog.map(item => ({ code: item.code as string | null, name: item.name, badgeTone: item.badgeTone })),
    ...[...grouped.keys()]
      .filter((code): code is string => code !== null && !knownCodes.has(code))
      .sort().map(code => ({ code, name: code })),
    { code: null, name: "Belum ditetapkan" },
  ];
  return codes.map(({ code, name, badgeTone }) => ({
    label_code: code, label_name: name,
    ...(badgeTone ? { badge_tone: badgeTone } : {}),
    count: grouped.get(code)?.count ?? 0,
    by_status: toStatusCounts(grouped.get(code)),
  }));
}

/**
 * Dates can originate as YYYY (stored as Jan 1) or YYYY-MM-DD; both are
 * counted by their UTC calendar year. NULL is never guessed from status or
 * stakeholder creation date.
 */
export function groupDashboardImplementationYears(
  rows: readonly RawImplementationDateStatus[],
): DashboardImplementationYearCount[] {
  const grouped = new Map<number | null, Bucket>();
  for (const row of rows) {
    const year = row.implementedAt?.getUTCFullYear() ?? null;
    addBucket(grouped, year, row.status, row.count);
  }
  return [...grouped].sort(([left], [right]) =>
    left === null ? 1 : right === null ? -1 : left - right)
    .map(([year, bucket]) => ({
      year,
      count: bucket.count,
      by_status: toStatusCounts(bucket),
    }));
}

export function selectedDashboardBreakdownRows<T extends {
  count: number;
  by_status: DashboardStatusCount[];
}>(
  rows: readonly T[],
  selectedStatuses: ReadonlySet<string>,
  options: { showZero: boolean; showUnassigned: boolean },
  isUnassigned: (row: T) => boolean,
): Array<T & { selectedCount: number }> {
  return rows.map((row) => ({
    ...row,
    selectedCount: row.by_status
      .filter(({ status }) => selectedStatuses.has(status))
      .reduce((total, entry) => total + entry.count, 0),
  })).filter((row) =>
    (options.showUnassigned || !isUnassigned(row)) &&
    (options.showZero || row.selectedCount > 0));
}
