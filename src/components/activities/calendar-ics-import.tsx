"use client";

import { useState } from "react";
import { CtisButton } from "@/components/ui/ctis-actions";
import { CtisNotice } from "@/components/ui/ctis-notice";
import { CtisPagination } from "@/components/ui/ctis-pagination";
import { useReferenceOptions } from "@/components/ui/reference-select";
import { formatJakartaDateTime, utcToJakartaDateTime } from "@/modules/activities/time";
import { activityStatuses, activityStatusLabels, type ActivityStatus } from "@/modules/activities/contract";
import { formatIcsDay, maxIcsBytes, maxIcsEvents, maxIcsSelections, type IcsSelection } from "@/modules/activities/ics-import-shared";
import type { IcsPreviewRow } from "@/modules/activities/ics-import";

type Preview = { rows: IcsPreviewRow[]; preview_token: string };
type ImportResult = { created: number; first_starts_at: string };
type ApiResponse<T> = { data?: T; error?: { message: string } };
type Classification = Omit<IcsSelection, "row">;
const pageSize = 25;
const yearOf = (row: IcsPreviewRow) => row.starts_at ? utcToJakartaDateTime(row.starts_at).date.slice(0, 4) : "";

export function CalendarIcsImport({ onImported }: { onImported: (date: string) => void }) {
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [classes, setClasses] = useState<Record<number, Classification>>({});
  const [bulkType, setBulkType] = useState("");
  const [bulkStatus, setBulkStatus] = useState<ActivityStatus | "">("");
  const [year, setYear] = useState("");
  const [unclassifiedOnly, setUnclassifiedOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState<"preview" | "commit" | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const { options, loading, error: optionsError } = useReferenceOptions("activity_type");
  const activeOptions = options.filter(option => option.isActive !== false);
  const isActive = (type: string) => activeOptions.some(option => option.code === type);
  const missingType = (row: number) => !classes[row] || !isActive(classes[row].activity_type);
  const missingSelected = selected.filter(missingType);
  const allClassified = missingSelected.length === 0;
  function clearPreview() {
    setPreview(null); setSelected([]); setClasses({}); setError(""); setSuccess(""); setYear(""); setUnclassifiedOnly(false); setPage(1);
    setBulkType(""); setBulkStatus("");
  }
  function classify(row: number, change: Partial<Classification>) {
    setClasses(current => ({ ...current, [row]: { ...current[row], ...change } }));
  }
  function applyBulk() {
    if (!bulkType && !bulkStatus) return;
    setClasses(current => {
      const next = { ...current };
      for (const row of selected) next[row] = {
        ...next[row],
        ...(bulkType ? { activity_type: bulkType } : {}),
        ...(bulkStatus ? { status: bulkStatus } : {}),
      };
      return next;
    });
  }
  async function send(mode: "preview" | "commit") {
    if (busy || !file || loading || optionsError) return;
    if (mode === "commit" && (!preview || !selected.length || selected.length > maxIcsSelections || !allClassified)) return;
    if (!file.name.toLowerCase().endsWith(".ics") || !file.size || file.size > maxIcsBytes) {
      setError("Pilih file .ics dengan ukuran maksimal 1 MiB."); return;
    }
    setBusy(mode); setError(""); setSuccess("");
    try {
      const form = new FormData();
      form.set("file", file);
      if (mode === "commit" && preview) {
        form.set("preview_token", preview.preview_token);
        form.set("selected", JSON.stringify(selected.map(row => ({ row, ...classes[row] }))));
      } else { clearPreview(); }
      const response = await fetch("/api/v1/activities/calendar/import?mode=" + mode, {
        method: "POST", body: form, cache: "no-store", credentials: "same-origin",
      });
      if (mode === "preview") {
        const result = await response.json() as ApiResponse<Preview>;
        if (!response.ok || !result.data) throw new Error(result.error?.message ?? "Pratinjau gagal.");
        setPreview(result.data);
        setClasses(Object.fromEntries(result.data.rows.filter(row => row.status === "ready").map(row => {
          const suggestion = row.suggested_activity_type ?? "";
          const activity_type = isActive(suggestion) ? suggestion : "";
          return [row.row, { activity_type, status: "SCHEDULED" as const }];
        })));
      } else {
        const result = await response.json() as ApiResponse<ImportResult>;
        if (!response.ok || !result.data) throw new Error(result.error?.message ?? "Impor gagal.");
        clearPreview();
        setSuccess(result.data.created + " kegiatan berhasil diimpor. Kalender diarahkan ke agenda pertama. Lakukan pratinjau ulang untuk batch berikutnya.");
        onImported(utcToJakartaDateTime(result.data.first_starts_at).date);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impor kalender gagal.");
      if (mode === "commit") { setPreview(null); setSelected([]); }
    } finally { setBusy(null); }
  }
  const ready = preview?.rows.filter(row => row.status === "ready") ?? [];
  const duplicates = preview?.rows.filter(row => row.status === "duplicate").length ?? 0;
  const invalid = preview?.rows.filter(row => row.status === "invalid").length ?? 0;
  const years = [...new Set((preview?.rows ?? []).map(yearOf).filter(Boolean))].sort();
  const unclassifiedCount = ready.filter(row => missingType(row.row)).length;
  const filtered = (preview?.rows ?? []).filter(row => (!year || yearOf(row) === year) && (!unclassifiedOnly || (row.status === "ready" && missingType(row.row))));
  const currentPage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)));
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const selectedLimit = selected.length > maxIcsSelections;
  return (
    <section className="panel calendar-ics-panel" aria-labelledby="calendar-ics-title">
      <div className="panel-head">
        <div><h2 id="calendar-ics-title">Impor Kalender</h2><p>Tambahkan riwayat dan jadwal kegiatan dari iCalendar (.ics).</p></div>
        <CtisButton intent="import" icon="download" disabled={busy !== null}
          aria-expanded={open} onClick={() => {
            if (open) { setFile(null); clearPreview(); }
            setOpen(value => !value);
          }}>{open ? "Tutup impor" : "Import .ics"}</CtisButton>
      </div>
      {open ? <div className="calendar-ics-body">
        <p className="text-muted">Maksimal 1 MiB / {maxIcsEvents} agenda per file, {maxIcsSelections} agenda per konfirmasi. Pilih hanya kegiatan yang boleh dibagikan ke workspace CTIS. Impor menambah data baru tanpa menimpa kegiatan lama.</p>
        <div className="calendar-ics-fields">
          <label className="field">File kalender (.ics)
            <input type="file" accept=".ics,text/calendar" disabled={busy !== null}
              onChange={event => { setFile(event.target.files?.[0] ?? null); clearPreview(); }} />
          </label>
        </div>
        {optionsError ? <CtisNotice tone="error">Pilihan jenis kegiatan tidak dapat dimuat.</CtisNotice> : null}
        <div className="calendar-ics-actions">
          <CtisButton intent="view" icon="eye" disabled={!file || loading || optionsError || busy !== null}
            busy={busy === "preview"} onClick={() => void send("preview")}>Pratinjau</CtisButton>
        </div>
        {error ? <CtisNotice tone="error">{error}</CtisNotice> : null}
        {success ? <CtisNotice tone="success">{success}</CtisNotice> : null}
        {preview ? <>
          <CtisNotice tone="info">{preview.rows.length} agenda: {ready.length} siap, {duplicates} duplikat/perlu diperiksa, {invalid} tidak valid. Jenis kegiatan dicocokkan dari metadata ICS atau saran judul dengan Master Data aktif. {ready.length - unclassifiedCount} jenis terisi, {unclassifiedCount} perlu dipilih. Periksa sebelum impor. Status awal Terjadwal, termasuk tanggal lampau. Pilih Selesai hanya jika pelaksanaan sudah dipastikan. PIC, metode dan stakeholder tidak ditebak.</CtisNotice>
          <div className="calendar-ics-fields">
            <label className="field">Tahun agenda
              <select value={year} disabled={busy !== null} onChange={event => { setYear(event.target.value); setPage(1); }}>
                <option value="">Semua tahun</option>
                {years.map(value => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
            <label className="field">Ubah jenis untuk agenda terpilih
              <select value={bulkType} disabled={busy !== null} onChange={event => setBulkType(event.target.value)}>
                <option value="">Tidak diubah</option>
                {activeOptions.map(option => <option key={option.code} value={option.code}>{option.label}</option>)}
              </select>
            </label>
            <label className="field">Ubah status untuk agenda terpilih
              <select value={bulkStatus} disabled={busy !== null} onChange={event => setBulkStatus(event.target.value as ActivityStatus | "")}>
                <option value="">Tidak diubah</option>
                {activityStatuses.map(value => <option key={value} value={value}>{activityStatusLabels[value]}</option>)}
              </select>
            </label>
          </div>
          <div className="calendar-ics-actions">
            <CtisButton intent="neutral" disabled={busy !== null || !filtered.some(row => row.status === "ready")}
              onClick={() => setSelected(current => [...new Set([...current, ...filtered.filter(row => row.status === "ready").map(row => row.row)])])}>Pilih semua yang siap dalam filter</CtisButton>
            <CtisButton intent="neutral" disabled={busy !== null || !selected.length}
              onClick={() => setSelected([])}>Kosongkan pilihan</CtisButton>
            <CtisButton intent="edit" disabled={busy !== null || !selected.length || (!bulkType && !bulkStatus)}
              onClick={applyBulk}>Terapkan ke {selected.length} pilihan</CtisButton>
            <span role="status">{selected.length} dipilih (seluruh halaman dan tahun)</span>
          </div>
          <div className="calendar-ics-actions">
            <CtisButton intent="view" disabled={busy !== null} onClick={() => { setUnclassifiedOnly(value => !value); setYear(""); setPage(1); }}>
              {unclassifiedOnly ? "Tampilkan seluruh agenda" : "Tampilkan yang belum memiliki jenis (" + unclassifiedCount + ")"}
            </CtisButton>
            <CtisButton intent="edit" disabled={busy !== null || !bulkType || !isActive(bulkType) || !missingSelected.length}
              onClick={() => setClasses(current => {
                const next = { ...current };
                for (const row of missingSelected) next[row] = { activity_type: bulkType, status: current[row]?.status ?? "SCHEDULED" };
                return next;
              })}>Isi jenis kosong pada pilihan ({missingSelected.length})</CtisButton>
          </div>
          {selectedLimit ? <CtisNotice tone="warning">Kurangi pilihan menjadi maksimal {maxIcsSelections} agenda per konfirmasi.</CtisNotice> : null}
          {selected.length > 0 && !allClassified ? <CtisNotice tone="warning">{missingSelected.length} dari {selected.length} agenda terpilih belum memiliki jenis aktif. Gunakan filter jenis kosong atau pilih jenis untuk mengisi bagian yang kosong.</CtisNotice> : null}
          <div className="table-wrap" role="region" aria-label="Pratinjau agenda ICS" tabIndex={0}>
            <table className="data-table calendar-ics-table">
              <thead><tr><th scope="col">Pilih</th><th scope="col">Agenda</th><th scope="col">Mulai (WIB)</th><th scope="col">Selesai (WIB)</th><th scope="col">Jenis kegiatan</th><th scope="col">Status kegiatan</th><th scope="col">Validasi</th></tr></thead>
              <tbody>{visible.length === 0 ? <tr><td colSpan={7}>Tidak ada agenda dalam filter ini.</td></tr> : null}{visible.map(row => (
                <tr key={row.row}>
                  <td><input type="checkbox" aria-label={"Pilih agenda " + row.row + ": " + row.title}
                    checked={selected.includes(row.row)} disabled={row.status !== "ready" || busy !== null}
                    onChange={event => setSelected(current => event.target.checked ? [...current, row.row] : current.filter(value => value !== row.row))} /></td>
                  <td><strong>{row.title}</strong>{row.all_day ? <small>Seharian / jam tidak ditentukan</small> : null}
                    {row.location ? <small>{row.location}</small> : null}
                    {row.description ? <details className="calendar-ics-description"><summary>Deskripsi</summary><small>{row.description}</small></details> : null}</td>
                  <td>{row.starts_at ? row.all_day ? formatIcsDay(row.starts_at) : formatJakartaDateTime(row.starts_at) : "—"}</td>
                  <td>{row.ends_at ? row.all_day ? formatIcsDay(row.ends_at, true) : formatJakartaDateTime(row.ends_at) : "—"}</td>
                  <td>{row.status === "ready" ? <><select aria-label={"Jenis agenda " + row.row} value={classes[row.row]?.activity_type ?? ""}
                    disabled={busy !== null} onChange={event => classify(row.row, { activity_type: event.target.value })}>
                    <option value="">Pilih jenis</option>
                    {activeOptions.map(option => <option key={option.code} value={option.code}>{option.label}</option>)}
                  </select>{missingType(row.row) ? <small>{row.classification_message || "Pilih jenis kegiatan aktif."}</small> : null}</> : "—"}</td>
                  <td>{row.status === "ready" ? <select aria-label={"Status agenda " + row.row} value={classes[row.row]?.status ?? "SCHEDULED"}
                    disabled={busy !== null} onChange={event => classify(row.row, { status: event.target.value as ActivityStatus })}>
                    {activityStatuses.map(value => <option key={value} value={value}>{activityStatusLabels[value]}</option>)}
                  </select> : "—"}</td>
                  <td><span className={"calendar-ics-status calendar-ics-status--" + row.status}>{row.status === "ready" ? "Siap" : row.status === "duplicate" ? "Periksa duplikat" : "Tidak valid"}</span><small>{row.message}</small></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <CtisPagination label="Halaman pratinjau ICS" page={currentPage} totalPages={Math.max(1, Math.ceil(filtered.length / pageSize))} onPageChange={setPage} />
          <div className="calendar-ics-actions">
            <CtisButton intent="import" icon="check-circle" disabled={busy !== null || !selected.length || selectedLimit || !allClassified}
              busy={busy === "commit"} onClick={() => void send("commit")}>Impor {selected.length} kegiatan terpilih</CtisButton>
            {missingSelected.length > 0 ? <span role="status">{missingSelected.length} pilihan masih perlu jenis kegiatan.</span> : null}
          </div>
        </> : null}
      </div> : null}
    </section>
  );
}
