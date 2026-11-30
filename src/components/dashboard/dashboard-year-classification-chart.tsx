"use client";

import { useMemo, useState } from "react";

import { Icon } from "@/components/ui/icon";
import { DashboardPastelBar } from "@/components/dashboard/dashboard-pastel-components";
import { dashboardCtisVisual, dashboardSectorVisual } from "@/components/dashboard/dashboard-category-visual";
import {
  buildDashboardPeriodAchievement,
  type DashboardYearCompositionMode,
} from "@/modules/dashboard/year-composition";
import type { DashboardStakeholderSummary } from "@/modules/dashboard/summary";

const numberFormat = new Intl.NumberFormat("id-ID");
type AchievementScope = "year" | "cumulative";

/**
 * Annual recap inspired by the reporting sheet: big "Capaian YYYY" KPI
 * followed by descending horizontal category bars, not a stacked year chart.
 * A second scope gives cumulative results through the selected year.
 */
export function DashboardYearClassificationChart({
  stakeholder, selectedStatuses, showUnassigned, showZero,
}: {
  stakeholder: DashboardStakeholderSummary;
  selectedStatuses: ReadonlySet<string>;
  showUnassigned: boolean;
  showZero: boolean;
}) {
  const [mode, setMode] = useState<DashboardYearCompositionMode>("ctis");
  const [scope, setScope] = useState<AchievementScope>("year");
  const [requestedYear, setRequestedYear] = useState<number | null>(null);

  const years = useMemo(
    () => stakeholder.by_implementation_year
      .map((row) => row.year)
      .filter((year): year is number => year !== null)
      .sort((left, right) => right - left),
    [stakeholder.by_implementation_year],
  );
  // Retain a chosen year across status changes, but handle sector-filtered
  // queries whose result does not contain that year any more.
  const selectedYear = requestedYear !== null && years.includes(requestedYear)
    ? requestedYear : years[0] ?? null;
  const firstYear = years[years.length - 1] ?? null;

  const achievement = useMemo(() => {
    if (selectedYear === null) return null;
    return buildDashboardPeriodAchievement({
      mode,
      bySector: stakeholder.by_implementation_year_sector ?? [],
      byLabel: stakeholder.by_implementation_year_ctis_label ?? [],
      sectors: stakeholder.by_sector,
      ctisLabels: stakeholder.by_ctis_label.filter(row => row.label_code !== null).map(row => ({ code: row.label_code!, name: row.label_name })),
      selectedStatuses, showUnassigned, showZero,
      yearFrom: scope === "cumulative" ? firstYear ?? selectedYear : selectedYear,
      yearTo: selectedYear,
    });
  }, [mode, stakeholder, selectedStatuses, showUnassigned, showZero, scope, firstYear, selectedYear]);

  const maxBar = Math.max(1, ...(achievement?.categories.map((row) => row.count) ?? []));
  const missingYearCount = stakeholder.by_implementation_year
    .find((row) => row.year === null)?.by_status
    .filter(({ status }) => selectedStatuses.has(status))
    .reduce((sum, row) => sum + row.count, 0) ?? 0;
  const title = selectedYear === null
    ? "CAPAIAN IMPLEMENTASI"
    : scope === "cumulative"
      ? `CAPAIAN S.D. ${selectedYear}`
      : `CAPAIAN ${selectedYear}`;

  return (
    <section aria-labelledby="dashboard-year-classification-title"
      className="panel dashboard-year-classification-panel dashboard-pastel-panel dashboard-sector-tone-government">
      <header className="dashboard-year-achievement-banner">
        <div className="dashboard-year-achievement-title-row">
          <div className="dashboard-year-achievement-title">
            <span className="dashboard-year-achievement-kicker">REKAP IMPLEMENTASI CTIS</span>
            <h2 id="dashboard-year-classification-title">{title}</h2>
          </div>
          <span aria-hidden="true" className="dashboard-year-achievement-decor">
            <Icon name="target" />
          </span>
        </div>
        <div className="dashboard-year-achievement-controls">
          <label>
            Tahun capaian
            <select aria-label="Pilih tahun capaian" disabled={!years.length}
              value={selectedYear ?? ""}
              onChange={(event) => setRequestedYear(Number(event.target.value))}>
              {years.map((year) => (
                <option key={year} value={year}>{year}</option>
              ))}
            </select>
          </label>
          <div aria-label="Periode perhitungan capaian" className="dashboard-year-achievement-choice" role="group">
            <button aria-pressed={scope === "year"} className={scope === "year" ? "selected" : ""}
              onClick={() => setScope("year")} type="button">Tahun tersebut</button>
            <button aria-pressed={scope === "cumulative"} className={scope === "cumulative" ? "selected" : ""}
              onClick={() => setScope("cumulative")} type="button">Akumulatif s.d. tahun</button>
          </div>
          <div aria-label="Rincian capaian menurut" className="dashboard-year-achievement-choice" role="group">
            <button aria-pressed={mode === "iiv"} className={mode === "iiv" ? "selected" : ""}
              onClick={() => setMode("iiv")} type="button">Sektor IIV</button>
            <button aria-pressed={mode === "ctis"} className={mode === "ctis" ? "selected" : ""}
              onClick={() => setMode("ctis")} type="button">Labeling CTIS</button>
          </div>
        </div>
      </header>

      <div className="dashboard-year-achievement-kpi">
        <span>Stakeholder</span>
        <strong aria-label={`Total ${numberFormat.format(achievement?.total ?? 0)} stakeholder`}>
          {numberFormat.format(achievement?.total ?? 0)}
        </strong>
        <small>{scope === "cumulative"
          ? `Total sejak ${firstYear ?? "awal pencatatan"} sampai ${selectedYear ?? "—"}`
          : `Mulai implementasi pada ${selectedYear ?? "tahun yang dipilih"}`}</small>
      </div>

      <div className="dashboard-year-achievement-detail">
        <div className="dashboard-year-achievement-detail-title">
          <h3>Rincian {mode === "iiv" ? "Sektor IIV" : "Labeling CTIS"}</h3>
          <span>Jumlah stakeholder</span>
        </div>
        {achievement?.categories.length ? (
          <ul className="dashboard-year-achievement-bars dashboard-pastel-bars">
            {achievement.categories.map((category) => (
              <DashboardPastelBar
                key={category.code ?? "unassigned"}
                name={category.name}
                count={category.count}
                maximum={maxBar}
                visual={mode === "iiv"
                  ? dashboardSectorVisual(
                    stakeholder.by_sector.find((sector) => sector.sector_id === category.code)?.sector_code,
                    category.name,
                    stakeholder.by_sector.find(sector => sector.sector_id === category.code)?.badge_tone,
                  )
                  : dashboardCtisVisual(category.code, stakeholder.by_ctis_label.find(row => row.label_code === category.code)?.badge_tone)}
              />
            ))}
          </ul>
        ) : (
          <p className="empty-state">
            {selectedYear === null
              ? "Belum ada stakeholder dengan tahun mulai implementasi."
              : "Belum ada data capaian untuk tahun, status, atau kategori yang dipilih."}
          </p>
        )}
      </div>

      <p className="dashboard-data-chart-caption">
        {scope === "cumulative"
          ? "Capaian akumulatif berdasarkan tahun mulai implementasi, bukan tahun pengajuan."
          : "Capaian stakeholder yang mulai implementasi tepat pada tahun terpilih."}
        {" "}Mengikuti filter sektor IIV dan status pada dashboard.
        {!showUnassigned && (achievement?.unclassifiedCount ?? 0) > 0
          ? ` ${numberFormat.format(achievement?.unclassifiedCount ?? 0)} stakeholder tanpa ${mode === "iiv" ? "Sektor IIV" : "Labeling CTIS"} tetap termasuk total namun tidak ditampilkan pada batang.`
          : ""}
        {missingYearCount > 0
          ? ` ${numberFormat.format(missingYearCount)} stakeholder tanpa tahun mulai implementasi tidak termasuk dalam capaian tahun.`
          : ""}
      </p>
    </section>
  );
}
