"use client";

import { useId, useState } from "react";

import {
  stakeholderDateInput,
  stakeholderDateMode,
  stakeholderDatePrecisionUnknown,
  stakeholderYearInput,
  type StakeholderDateMode,
  type StakeholderDatePrecision,
} from "@/modules/stakeholders/year";

/** One field: explicit year-only OR a real, operator-supplied full calendar date. */
export function StakeholderFlexibleDateField({
  label,
  name,
  initialValue = null,
  precision = null,
}: {
  label: string;
  name: "submitted_at" | "implemented_at";
  initialValue?: string | null;
  precision?: StakeholderDatePrecision;
}) {
  const initialMode = stakeholderDateMode(initialValue, precision);
  const inputId = useId();
  const modeId = useId();
  const [mode, setMode] = useState<StakeholderDateMode>(initialMode);
  const [year, setYear] = useState(stakeholderYearInput(initialValue));
  const [exact, setExact] = useState(initialMode === "day"
    ? stakeholderDateInput(initialValue, precision) : "");

  return (
    <div className="field stakeholder-flexible-date-field">
      <label htmlFor={inputId}>{label}</label>
      <div className="stakeholder-flexible-date-controls">
        <select id={modeId} aria-label={`Format ${label}`} value={mode}
          onChange={event => setMode(event.target.value as StakeholderDateMode)}>
          <option value="year">Tahun saja</option>
          <option value="day">Tanggal lengkap</option>
        </select>
        {mode === "year" ? (
          <input id={inputId} name={name} type="number" inputMode="numeric"
            min={1000} max={9999} step={1} placeholder="Contoh: 2023"
            value={year} onChange={event => setYear(event.target.value)} />
        ) : (
          <input id={inputId} name={name} type="date"
            value={exact} required
            onChange={event => {
              setExact(event.target.value);
              if (event.target.value) setYear(event.target.value.slice(0, 4));
            }} />
        )}
      </div>
      <small>
        {mode === "year"
          ? "Untuk rekap tahunan. Tanggal dan bulan tidak dianggap diketahui."
          : "Tanggal lengkap disimpan untuk pemeriksaan detail, dan tahunnya tetap masuk rekap."}
      </small>
      {stakeholderDatePrecisionUnknown(initialValue, precision) ? (
        <small>Catatan lama bertanggal 1 Januari: presisi aslinya belum dapat dipastikan.
          Pilih tanggal lengkap hanya jika sudah dikonfirmasi.</small>
      ) : null}
    </div>
  );
}
