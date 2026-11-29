"use client";

import { useRef, useState } from "react";

import { Icon } from "@/components/ui/icon";
import {
  MAX_VM_CSV_BYTES, MAX_VM_CSV_ROWS, VM_CSV_TEMPLATE,
  VmCsvError, parseVmCsv,
} from "@/modules/infrastructure/vm-assets/csv";

export function VmCsvImport({ onImported }: { onImported: () => void }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const picker = useRef<HTMLInputElement>(null);

  async function select(file: File | null) {
    setRows([]);
    setError("");
    setSuccess("");
    if (!file) return;
    try {
      if (file.size > MAX_VM_CSV_BYTES) throw new VmCsvError("CSV maksimal 128 KB.");
      const parsed = parseVmCsv(await file.text());
      setRows(parsed);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "CSV tidak valid.");
    }
  }

  async function importRows() {
    if (busy || !rows.length || rows.length > MAX_VM_CSV_ROWS) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const response = await fetch("/api/v1/infrastructure/vm-assets/import", {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows }),
      });
      const json = await response.json() as {
        data?: { imported?: number };
        error?: { message?: string };
      };
      if (!response.ok || !json.data) {
        throw new Error(json.error?.message ?? "Impor CSV tidak berhasil.");
      }
      setSuccess(json.data.imported + " VM berhasil ditambahkan ke inventaris.");
      setRows([]);
      if (picker.current) picker.current.value = "";
      onImported();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impor gagal.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="documents-upload-area vm-csv-import">
      <button className="action-button secondary" type="button" disabled={busy}
        onClick={() => { setOpen(value => !value); setError(""); }}>
        <Icon name="upload" />{open ? "Tutup Import" : "Impor CSV"}
      </button>
      {open ? (
        <div className="documents-upload-form">
          <strong>Impor inventaris VM (maksimal 50 baris)</strong>
          <p>Wajib hanya <code>name</code>. Hostname disarankan; kode inventaris lama opsional.
            Status kosong otomatis Running; informasi lain opsional.
            Data password dan credential tidak boleh dimasukkan melalui CSV.</p>
          <a className="action-button secondary" download="template-inventaris-vm.csv"
            href={"data:text/csv;charset=utf-8," + encodeURIComponent(VM_CSV_TEMPLATE)}>
            <Icon name="download" />Unduh template CSV
          </a>
          <label className="field">Pilih file CSV
            <input ref={picker} type="file" accept=".csv,text/csv" disabled={busy}
              onChange={event => void select(event.target.files?.[0] ?? null)} />
          </label>
          {rows.length ? (
            <>
              <p role="status">{rows.length} baris siap diimpor. Semua baris akan dibatalkan jika satu baris bermasalah.</p>
              <ul>{rows.slice(0, 3).map((row, index) => (
                <li key={index}>{String(row.name)}{row.hostname ? " — " + String(row.hostname) : ""}</li>
              ))}</ul>
              <button className="action-button" type="button" disabled={busy}
                onClick={() => void importRows()}>
                <Icon name="check-circle" />{busy ? "Mengimpor..." : "Impor " + rows.length + " VM"}
              </button>
            </>
          ) : null}
        </div>
      ) : null}
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {success ? <p className="documents-success" role="status">{success}</p> : null}
    </div>
  );
}
