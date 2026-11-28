import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const dashboard = readFileSync(new URL("../../src/components/dashboard/dashboard-summary.tsx", import.meta.url), "utf8");
const styles = readFileSync(new URL("../../src/app/globals.css", import.meta.url), "utf8");
const icons = readFileSync(new URL("../../src/components/ui/icon.tsx", import.meta.url), "utf8");

describe("Dashboard visual V3", () => {
  it("uses real counters and legible colored status icons", () => {
    expect(dashboard).toContain("dashboard-status-card-icon");
    expect(dashboard).toContain("numberFormat.format(stakeholder.total)");
    expect(dashboard).toContain("numberFormat.format(statusCounts.get(status) ?? 0)");
    expect(dashboard).toContain('active: "check-circle"');
    expect(dashboard).not.toContain(">138<");
  });

  it("reuses the nine sector tones and labels in both charts", () => {
    const categoryTheme = readFileSync(new URL(
      "../../src/components/dashboard/dashboard-category-visual.ts",
      import.meta.url,
    ), "utf8");
    expect(dashboard).toContain("dashboardSectorIcons[getSectorTone(");
    expect(categoryTheme).toContain("dashboardSectorIcons: Record<SectorTone, IconName>");
    expect(categoryTheme).toContain("dashboardCtisCategoryVisual");
    expect(dashboard).toContain("dashboard-monitor-sector-name");
    expect(dashboard).toContain("dashboard-sector-glyph");
    expect(dashboard).toContain("getSectorTone(sector.sector_code, sector.sector_name)");
    expect(icons).toContain("landmark:");
    expect(icons).toContain("wheat:");
  });

  it("preserves existing filters, permissions and true API aggregates", () => {
    expect(dashboard).toContain("visibleDashboardSectors(stakeholder?.by_sector ?? [], visibility)");
    expect(dashboard).toContain("visibleDashboardSectorStatusRows(visibleSectors, sectorCounts, status, showZero)");
    expect(dashboard).toContain("Tampilkan belum ditetapkan");
    expect(dashboard).toContain("Tampilkan nilai 0");
  });

  it("enlarges chart typography and bars without nested scrolling", () => {
    expect(styles).toContain("/* Dashboard visual V3:");
    expect(styles).toContain(".dashboard-sector-panel .dashboard-sector-bars");
    expect(styles).toContain(".dashboard-monitor-panel .dashboard-monitor-bars");
    expect(styles).toContain("max-height:none;overflow:visible");
    expect(styles).toContain("height:12px");
    expect(styles).toContain("height:11px");
  });

  it("omits the legacy SOP note and sector spotlight, replacing empty space with the selected-status coverage chart", () => {
    expect(dashboard).not.toContain("SOROTAN SEKTOR");
    expect(dashboard).not.toContain("Status Aktif mengikuti nilai database");
    expect(dashboard).toContain('className="dashboard-selected-coverage"');
    expect(dashboard).toContain('dashboard-selected-coverage-segment');
    expect(dashboard).toContain("selectedDashboardStatusCount(statusCounts, selectedStatuses)");
    expect(styles).toContain("Dashboard progress & internal team V4");
  });

  it("adds CTIS labeling and implementation-year charts only to the progress dashboard", () => {
    const source = readFileSync(new URL("../../src/modules/dashboard/summary.ts", import.meta.url), "utf8");
    expect(dashboard).toContain("STAKEHOLDER BERDASARKAN LABELING CTIS");
    expect(dashboard).toContain("TAHUN MULAI IMPLEMENTASI");
    expect(dashboard).toContain("selectedDashboardBreakdownRows");
    expect(dashboard).toContain("row.label_code === null");
    expect(dashboard).toContain("row.year === null");
    expect(dashboard).toContain("selectedStatusSet");
    // A NULL date is tracked separately, not presented as a calendar year.
    expect(dashboard).toContain("{ showZero, showUnassigned: false }");
    expect(dashboard).toContain("yearUnassignedCount");
    expect(dashboard).toContain("Nilai kosong tidak diberi tahun buatan.");
    // The progress page should have one chart pair, not duplicates.
    expect(dashboard.match(/className="dashboard-new-chart-grid"/g)).toHaveLength(1);
    expect(dashboard).toContain("DASHBOARD PROGRESS IMPLEMENTASI");
    expect(source).toContain('by: ["ctisLabelCode", "status"]');
    expect(source).toContain('by: ["implementedAt", "status"]');
    expect(source).toContain("sumCounts(byCtisLabel) !== total");
    expect(source).toContain("sumCounts(byImplementationYear) !== total");
    expect(styles).toContain(".dashboard-new-chart-grid");
    expect(styles).toContain(".dashboard-ctis-label-bars");
    expect(styles).toContain(".dashboard-implementation-year-bars");
    expect(styles).toContain("@media(max-width:1050px)");
  });

  it("matches the Capaian YYYY reference: large annual total and ranked horizontal breakdown", () => {
    const chart = readFileSync(new URL(
      "../../src/components/dashboard/dashboard-year-classification-chart.tsx",
      import.meta.url,
    ), "utf8");
    const summary = readFileSync(new URL("../../src/modules/dashboard/summary.ts", import.meta.url), "utf8");
    expect(dashboard).toContain("<DashboardYearClassificationChart");
    expect(dashboard.match(/<DashboardYearClassificationChart/g)).toHaveLength(1);
    expect(chart).toContain('scope === "cumulative"');
    expect(chart).toContain("CAPAIAN");
    expect(chart).toContain("Stakeholder");
    expect(chart).toContain("dashboard-year-achievement-kpi");
    expect(chart).toContain("dashboard-year-achievement-bars");
    expect(chart).toContain("<DashboardPastelBar");
    expect(styles).toContain(".dashboard-pastel-bar-track");
    expect(chart).toContain("Pilih tahun capaian");
    expect(chart).toContain("Tahun tersebut");
    expect(chart).toContain("Akumulatif s.d. tahun");
    expect(chart).toContain("Sektor IIV");
    expect(chart).toContain("Labeling CTIS");
    expect(chart).toContain('aria-pressed={mode === "iiv"}');
    expect(chart).toContain('aria-pressed={mode === "ctis"}');
    expect(chart).toContain("stakeholder.by_implementation_year_sector");
    expect(chart).toContain("stakeholder.by_implementation_year_ctis_label");
    expect(chart).toContain("selectedStatuses");
    expect(chart).toContain("showUnassigned");
    expect(chart).toContain("showZero");
    expect(chart).not.toContain("dashboard-year-classification-stack");
    expect(summary).toContain('by: ["implementedAt", "sectorId", "ctisLabelCode", "status"]');
    expect(summary).toContain("sumCounts(yearClassifications.by_sector) !== total");
    expect(summary).toContain("sumCounts(yearClassifications.by_ctis_label) !== total");
    expect(styles).toContain(".dashboard-year-achievement-banner");
    expect(styles).toContain(".dashboard-year-achievement-kpi");
    expect(styles).toContain(".dashboard-year-achievement-bars");
    expect(styles).toContain("@media(max-width:700px)");
  });

  it("shares pastel icons, colors, typography and row components across new charts", () => {
    const palette = readFileSync(new URL(
      "../../src/components/dashboard/dashboard-category-visual.ts",
      import.meta.url,
    ), "utf8");
    const primitives = readFileSync(new URL(
      "../../src/components/dashboard/dashboard-pastel-components.tsx",
      import.meta.url,
    ), "utf8");
    const annual = readFileSync(new URL(
      "../../src/components/dashboard/dashboard-year-classification-chart.tsx",
      import.meta.url,
    ), "utf8");
    expect(dashboard).toContain("<DashboardPastelPanelHeading");
    expect(dashboard).toContain("<DashboardPastelBar");
    expect(annual).toContain("<DashboardPastelBar");
    expect(annual).toContain("dashboardSectorVisual(");
    expect(annual).toContain("dashboardCtisVisual(");
    expect(palette).toContain("dashboardYearTone");
    expect(palette).toContain("graduation-cap");
    expect(palette).toContain("factory");
    expect(palette).toContain("globe");
    expect(primitives).toContain("dashboard-pastel-bar-row");
    expect(primitives).toContain("dashboard-pastel-bar-icon");
    expect(primitives).toContain("dashboard-pastel-panel-head");
    expect(styles).toContain("Dashboard pastel visual language V5");
    expect(styles).toContain("var(--dashboard-sector-color");
    expect(styles).toContain("var(--tech)");
    expect(styles).toContain("var(--sans)");
    expect(styles).toContain("prefers-reduced-motion");
    expect(styles).toContain('data-theme="dark"');
  });

  it("separates progress and internal metrics without changing permissions", () => {
    expect(dashboard).toContain('view?: "progress" | "internal"');
    expect(dashboard).toContain('view === "progress"');
    expect(dashboard).toContain('view === "internal"');
    expect(dashboard).toContain('className="dashboard-internal-shortcuts"');
    expect(dashboard).toContain('title: "STAKEHOLDER MINAT PER SEKTOR"');
    expect(dashboard).toContain('title: "STAKEHOLDER KEDALUWARSA PER SEKTOR"');
    expect(dashboard).toContain("summary.activities.upcoming");
    expect(dashboard).toContain("summary.vm_inventory");
    expect(dashboard).toContain("summary.recent_activity");
  });
});
