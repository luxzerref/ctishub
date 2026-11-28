import { Icon } from "@/components/ui/icon";
import {
  selectedDashboardBreakdownRows,
  type DashboardCtisLabelCount,
  type DashboardImplementationYearCount,
} from "@/modules/dashboard/implementation-series";

const formatCount = new Intl.NumberFormat("id-ID");

export function DashboardImplementationCharts({
  labels,
  years,
  selectedStatuses,
  showZero,
  showUnassigned,
}: {
  labels: DashboardCtisLabelCount[];
  years: DashboardImplementationYearCount[];
  selectedStatuses: ReadonlySet<string>;
  showZero: boolean;
  showUnassigned: boolean;
}) {
  const visibility = { showUnassigned, showZero };
  const labelRows = selectedDashboardBreakdownRows(
    labels, selectedStatuses, visibility, (item) => item.label_code === null,
  ).sort((left, right) => right.selectedCount - left.selectedCount ||
    left.label_name.localeCompare(right.label_name, "id-ID"));
  const yearRows = selectedDashboardBreakdownRows(
    years, selectedStatuses, visibility, (item) => item.year === null,
  );
  const datedYears = yearRows.filter(
    (item): item is typeof item & { year: number } => item.year !== null,
  );
  const withoutYear = yearRows.find((item) => item.year === null);
  const labelMaximum = Math.max(1, ...labelRows.map((item) => item.selectedCount));
  const yearMaximum = Math.max(1, ...datedYears.map((item) => item.selectedCount));
  const yearTotal = datedYears.reduce((total, item) => total + item.selectedCount, 0);

  return (
    <section className="dashboard-implementation-breakdowns"
      aria-label="Grafik Labeling CTIS dan tahun mulai implementasi">
      <section className="panel dashboard-breakdown-panel" aria-labelledby="dashboard-label-chart-title">
        <div className="panel-head">
          <div className="panel-head-left">
            <span className="panel-icon"><Icon name="layers" /></span>
            <div>
              <h2 id="dashboard-label-chart-title">STAKEHOLDER BERDASARKAN LABELING CTIS</h2>
              <p>Distribusi seluruh kategori Labeling CTIS menurut status yang dipilih.</p>
            </div>
          </div>
        </div>
        {labelRows.length ? (
          <ul className="dashboard-label-breakdown">
            {labelRows.map((item) => (
              <li key={item.label_code ?? "__unassigned__"}
                aria-label={`${item.label_name}: ${formatCount.format(item.selectedCount)} stakeholder`}>
                <span className="dashboard-breakdown-name">{item.label_name}</span>
                <span className="dashboard-breakdown-track" aria-hidden="true">
                  <i style={{ width: `${(item.selectedCount / labelMaximum) * 100}%` }} />
                </span>
                <strong>{formatCount.format(item.selectedCount)}</strong>
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty-state">Belum ada data Labeling CTIS untuk status dan filter tampilan ini.</p>
        )}
      </section>
      <section className="panel dashboard-breakdown-panel" aria-labelledby="dashboard-year-chart-title">
        <div className="panel-head">
          <div className="panel-head-left">
            <span className="panel-icon"><Icon name="chart" /></span>
            <div>
              <h2 id="dashboard-year-chart-title">TAHUN MULAI IMPLEMENTASI</h2>
              <p>Jumlah stakeholder berdasarkan tahun implementasi yang tercatat, bukan tahun registrasi.</p>
            </div>
          </div>
        </div>
        <div className="dashboard-year-kpi">
          <strong>{formatCount.format(yearTotal)}</strong>
          <span>Stakeholder memiliki tahun implementasi pada status yang dipilih</span>
        </div>
        {datedYears.length ? (
          <div className="dashboard-year-chart-scroll">
            <ul className="dashboard-year-chart" aria-label="Jumlah stakeholder per tahun mulai implementasi">
              {datedYears.map((item) => (
                <li key={item.year}
                  aria-label={`Tahun ${item.year}: ${formatCount.format(item.selectedCount)} stakeholder`}>
                  <strong>{formatCount.format(item.selectedCount)}</strong>
                  <span className="dashboard-year-column-track" aria-hidden="true">
                    <i style={{
                      height: item.selectedCount
                        ? `${Math.max(5, (item.selectedCount / yearMaximum) * 100)}%`
                        : "0%",
                    }} />
                  </span>
                  <span className="dashboard-year-label">{item.year}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="empty-state">Belum ada tahun mulai implementasi untuk status dan filter tampilan ini.</p>
        )}
        {withoutYear ? (
          <p className="dashboard-breakdown-unassigned">
            Tahun implementasi belum diisi: <strong>{formatCount.format(withoutYear.selectedCount)}</strong> stakeholder
          </p>
        ) : null}
        <p className="dashboard-breakdown-note">
          Isian tahun saja (YYYY) dan tanggal lengkap dikelompokkan pada tahun kalender yang sama.
          Data yang belum memiliki tahun tidak ditebak.
        </p>
      </section>
    </section>
  );
}
