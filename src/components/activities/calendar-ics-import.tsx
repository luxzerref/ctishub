"use client";

import { useState } from "react";
import { CtisButton } from "@/components/ui/ctis-actions";
import { CtisNotice } from "@/components/ui/ctis-notice";
import { useReferenceOptions } from "@/components/ui/reference-select";
import { formatJakartaDateTime, utcToJakartaDateTime } from "@/modules/activities/time";
import type { IcsPreviewRow } from "@/modules/activities/ics-import";

type Preview = { rows: IcsPreviewRow[]; preview_token: string };
type ImportResult = { created: number; first_starts_at: string };
type ApiResponse<T> = { data?: T; error?: { message: string } };

export function CalendarIcsImport({ onImported }: { onImported: (date: string) => void }) {
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [type, setType] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [busy, setBusy] = useState<"preview" | "commit" | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const { options, loading, error: optionsError } = useReferenceOptions("activity_type");
  const activeType = options.some(option => option.code === type && option.isActive !== false);
  function clearPreview() {
    setPreview(null); setSelected([]); setError(""); setSuccess("");
  }
  async function send(mode: "preview" | "commit") {
    if (busy || !file || !activeType) return;
    if (mode === "commit" && (!preview || !selected.length)) return;
    if (!file.name.toLowerCase().endsWith(".ics") || !file.size || file.size > 1024 * 1024) {
      setError("Pilih file .ics dengan ukuran maksimal 1 MiB."); return;
    }
    setBusy(mode); setError(""); setSuccess("");
    try {
      const params = new URLSearchParams({ mode, activity_type: type });
      const headers: Record<string, string> = { "Content-Type": "text/calendar" };
      if (mode === "commit" && preview) {
        params.set("selected", selected.join(","));
        headers["x-ctis-preview-token"] = preview.preview_token;
      } else { setPreview(null); setSelected([]); }
      const response = await fetch("/api/v1/activities/calendar/import?" + params, {
        method: "POST", body: file, headers, cache: "no-store", credentials: "same-origin",
      });
      if (mode === "preview") {
        const result = await response.json() as ApiResponse<Preview>;
        if (!response.ok || !result.data) throw new Error(result.error?.message ?? "Pratinjau gagal.");
        setPreview(result.data);
        // Start with no selection: review the events and explicitly choose what to share.
        setSelected([]);
      } else {
        const result = await response.json() as ApiResponse<ImportResult>;
        if (!response.ok || !result.data) throw new Error(result.error?.message ?? "Impor gagal.");
        setPreview(null); setSelected([]);
        setSuccess(result.data.created + " kegiatan berhasil diimpor. Kalender diarahkan ke agenda pertama. Jika tidak terlihat, periksa filter.");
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
  return (
    <section className="panel calendar-ics-panel" aria-labelledby="calendar-ics-title">
      <div className="panel-head">
        <div><h2 id="calendar-ics-title">Impor Kalender</h2><p>Tambahkan kegiatan dari file iCalendar (.ics).</p></div>
        <CtisButton intent="import" icon="download" disabled={busy !== null}
          aria-expanded={open} onClick={() => {
            if (open) { setFile(null); clearPreview(); }
            setOpen(value => !value);
          }}>
          {open ? "Tutup impor" : "Import .ics"}
        </CtisButton>
      </div>
      {open ? <div className="calendar-ics-body">
        <p className="text-muted">Maksimal 1 MiB / 100 agenda. Waktu ditampilkan dalam WIB. Pilih hanya kegiatan yang boleh dibagikan ke workspace CTIS. Impor menambah data baru dan tidak mengubah kegiatan lama.</p>
        <div className="calendar-ics-fields">
          <label className="field">File kalender (.ics)
            <input type="file" accept=".ics,text/calendar" disabled={busy !== null}
              onChange={event => { setFile(event.target.files?.[0] ?? null); clearPreview(); }} />
          </label>
          <label className="field">Jenis kegiatan (untuk agenda yang dipilih)
            <select value={type} disabled={busy !== null || loading || optionsError}
              onChange={event => { setType(event.target.value); clearPreview(); }}>
              <option value="">{loading ? "Memuat jenis..." : "Pilih jenis kegiatan"}</option>
              {options.filter(option => option.isActive !== false).map(option =>
                <option key={option.code} value={option.code}>{option.label}</option>)}
            </select>
          </label>
        </div>
        {optionsError ? <CtisNotice tone="error">Pilihan jenis kegiatan tidak dapat dimuat.</CtisNotice> : null}
        <div className="calendar-ics-actions">
          <CtisButton intent="view" icon="eye" disabled={!file || !activeType || busy !== null}
            busy={busy === "preview"} onClick={() => void send("preview")}>Pratinjau</CtisButton>
        </div>
        {error ? <CtisNotice tone="error">{error}</CtisNotice> : null}
        {success ? <CtisNotice tone="success">{success}</CtisNotice> : null}
        {preview ? <>
          <CtisNotice tone="info">{preview.rows.length} agenda: {ready.length} siap, {duplicates} duplikat, {invalid} tidak didukung/tidak valid. Semua agenda terpilih akan berstatus Terjadwal. Agenda seharian dipetakan ke rentang tanggal WIB; PIC dan stakeholder tidak ditebak.</CtisNotice>
          <div className="calendar-ics-actions">
            <CtisButton intent="neutral" disabled={busy !== null || !ready.length}
              onClick={() => setSelected(ready.map(row => row.row))}>Pilih semua yang siap</CtisButton>
            <CtisButton intent="neutral" disabled={busy !== null || !selected.length}
              onClick={() => setSelected([])}>Kosongkan pilihan</CtisButton>
            <span role="status">{selected.length} dipilih</span>
          </div>
          <div className="table-wrap" role="region" aria-label="Pratinjau agenda ICS" tabIndex={0}>
            <table className="data-table calendar-ics-table">
              <thead><tr><th scope="col">Pilih</th><th scope="col">Agenda</th><th scope="col">Mulai (WIB)</th><th scope="col">Selesai (WIB)</th><th scope="col">Lokasi</th><th scope="col">Validasi</th></tr></thead>
              <tbody>{preview.rows.map(row => (
                <tr key={row.row}>
                  <td><input type="checkbox" aria-label={"Pilih agenda " + row.row + ": " + row.title}
                    checked={selected.includes(row.row)} disabled={row.status !== "ready" || busy !== null}
                    onChange={event => setSelected(current => event.target.checked ? [...current, row.row] : current.filter(value => value !== row.row))} /></td>
                  <td><strong>{row.title}</strong>{row.all_day ? <small>Seharian</small> : null}
                    {row.description ? <details className="calendar-ics-description"><summary>Deskripsi</summary><small>{row.description}</small></details> : null}</td>
                  <td>{row.starts_at ? formatJakartaDateTime(row.starts_at) : "—"}</td>
                  <td>{row.ends_at ? formatJakartaDateTime(row.ends_at) : "—"}{row.all_day && row.ends_at ? <small>Batas akhir eksklusif</small> : null}</td>
                  <td>{row.location ?? "—"}</td>
                  <td><span className={"calendar-ics-status calendar-ics-status--" + row.status}>{row.status === "ready" ? "Siap" : row.status === "duplicate" ? "Duplikat" : "Tidak valid"}</span><small>{row.message}</small></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <div className="calendar-ics-actions">
            <CtisButton intent="import" icon="check-circle" disabled={busy !== null || selected.length === 0 || !activeType}
              busy={busy === "commit"} onClick={() => void send("commit")}>
              Impor {selected.length} kegiatan terpilih
            </CtisButton>
          </div>
        </> : null}
      </div> : null}
    </section>
  );
}
