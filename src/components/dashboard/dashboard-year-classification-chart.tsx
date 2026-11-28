"use client";

import { useMemo, useState } from "react";

import { Icon } from "@/components/ui/icon";
import {
  buildDashboardYearComposition,
  type DashboardYearCompositionMode,
} from "@/modules/dashboard/year-composition";
import type { DashboardStakeholderSummary } from "@/modules/dashboard/summary";
import { ctisLabelOptions } from "@/modules/stakeholders/ctis-labeling";

const numberFormat = new Intl.NumberFormat("id-ID");
// Fixed category colors: IIV follows the existing nine-sector chart palette.
const iivColors = [
  "#5384d1", "#dc9b36", "#9570d4", "#229f83", "#d46c91",
  "#269dc0", "#84aa41", "#b96782", "#6b829a",
];
const labelColors = [
  "#5384d1", "#6c77db", "#b46dcc", "#d46c91", "#b96782",
  "#229f83", "#dc9b36", "#9570d4", "#269dc0", "#84aa41",
  "#407eaa", "#d17d51", "#777d9a",
];
const unknownColor = "#94a3b8";

export function DashboardYearClassificationChart({
  stakeholder, selectedStatuses, showUnassigned, showZero,
}: {
  stakeholder: DashboardStakeholderSummary;
  selectedStatuses: ReadonlySet<string>;
  showUnassigned: boolean;
  showZero: boolean;
}) {
  const [mode, setMode] = useState<DashboardYearCompositionMode>("iiv");

  const data = useMemo(() => buildDashboardYearComposition({
    mode,
    bySector: stakeholder.by_implementation_year_sector ?? [],
    byLabel: stakeholder.by_implementation_year_ctis_label ?? [],
    sectors: stakeholder.by_sector,
    selectedStatuses, showUnassigned, showZero,
  }), [mode, stakeholder, selectedStatuses, showUnassigned, showZero]);

  const maxCount = Math.max(1, ...data.years.map((year) => year.total));
  const sectorColors = useMemo(() => new Map(
    stakeholder.by_sector
      .filter(({ sector_id }) => sector_id !== null)
      .map(({ sector_id, sector_code }) => {
        const index = Number(sector_code.replace(/^SKT/i, "")) - 1;
        return [sector_id, iivColors[Number.isInteger(index) && index >= 0 && index < iivColors.length ? index : 8]] as const;
      }),
  ), [stakeholder.by_sector]);

  function colorFor(code: string | null) {
    if (code === null) return unknownColor;
    if (mode === "iiv") return sectorColors.get(code) ?? unknownColor;
    const index = ctisLabelOptions.findIndex((option) => option.code === code);
    return labelColors[index >= 0 ? index % labelColors.length : labelColors.length - 1];
  }

  return (
    <section aria-labelledby="dashboard-year-classification-title" className="panel dashboard-year-classification-panel">
      <div className="panel-head dashboard-year-classification-heading">
        <div className="panel-head-left">
          <span className="panel-icon cyan"><Icon name="chart" /></span>
          <div>
            <h2 id="dashboard-year-classification-title">KOMPOSISI TAHUN MULAI IMPLEMENTASI</h2>
            <p>Perbandingan jumlah stakeholder per tahun, dikelompokkan menurut sektor IIV atau Labeling CTIS.</p>
          </div>
        </div>
        <div aria-label="Kelompok grafik tahun implementasi" className="dashboard-year-classification-switch" role="group">
          <button aria-pressed={mode === "iiv"}
            className={mode === "iiv" ? "selected" : ""}
            onClick={() => setMode("iiv")} type="button">
            Sektor IIV
          </button>
          <button aria-pressed={mode === "ctis"}
            className={mode === "ctis" ? "selected" : ""}
            onClick={() => setMode("ctis")} type="button">
            Labeling CTIS
          </button>
        </div>
      </div>

      {data.years.length ? (
        <>
          <div className="dashboard-year-classification-scroll">
            <ul aria-label={mode === "iiv"
              ? "Tahun implementasi menurut sektor IIV"
              : "Tahun implementasi menurut Labeling CTIS"}
              className="dashboard-year-classification-columns">
              {data.years.map((year) => (
                <li className="dashboard-year-classification-column" key={year.year}>
                  <strong>{numberFormat.format(year.total)}</strong>
                  <div className="dashboard-year-classification-rail">
                    <div className="dashboard-year-classification-stack"
                      style={{ height: `${(year.total / maxCount) * 100}%` }}>
                      {year.segments.map((segment) => (
                        <span
                          aria-label={`${year.year}, ${segment.name}: ${numberFormat.format(segment.count)} stakeholder`}
                          className="dashboard-year-classification-segment"
                          key={segment.code ?? "unassigned"}
                          role="img"
                          style={{
                            backgroundColor: colorFor(segment.code),
                            height: `${(segment.count / year.total) * 100}%`,
                          }}
                          tabIndex={0}
                          title={`${segment.name}: ${numberFormat.format(segment.count)} stakeholder (${year.year})`}
                        />
                      ))}
                    </div>
                  </div>
                  <span className="dashboard-year-classification-year">{year.year}</span>
                </li>
              ))}
            </ul>
          </div>
          <ul aria-label="Legenda kelompok" className="dashboard-year-classification-legend">
            {data.categories.map((category) => (
              <li key={category.code ?? "unassigned"}>
                <i aria-hidden="true" style={{ backgroundColor: colorFor(category.code) }} />
                <span>{category.name}</span>
                <strong>{numberFormat.format(category.count)}</strong>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="empty-state">Belum ada tahun mulai implementasi untuk status dan kategori yang dipilih.</p>
      )}
      <p className="dashboard-data-chart-caption">
        <strong>{numberFormat.format(data.countedInYears)} stakeholder</strong> dalam batang tahun yang ditampilkan.
        {showUnassigned
          ? ` ${numberFormat.format(data.missingYearCount)} stakeholder tanpa tahun implementasi dicatat terpisah.`
          : " Aktifkan “Tampilkan belum ditetapkan” untuk melihat jumlah stakeholder tanpa tahun."}
        {!showUnassigned
          ? " Kategori tanpa sektor IIV/Labeling CTIS tidak ditampilkan."
          : ""}
        {" "}Grafik mengikuti filter sektor dan status dashboard.
      </p>
    </section>
  );
}
