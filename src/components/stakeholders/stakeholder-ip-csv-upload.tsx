"use client";

import { useRef, useState } from "react";

import { Icon } from "@/components/ui/icon";
import {
  IP_CSV_TEMPLATE,
  MAX_IP_CSV_BYTES,
  MAX_IP_CSV_ROWS,
  IpWhitelistCsvError,
  parseIpWhitelistCsv,
} from "@/modules/stakeholders/ip-whitelist-csv";

/** Import is a database inventory operation, NOT a Nextcloud file upload. */
export function StakeholderIpCsvUpload({
  stakeholderId,
  onImported,
}: {
  stakeholderId: string;
  onImported: () => void;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Array<Record<string, string>>>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function selectCsv(file: File | null) {
    setRows([]);
    setError("");
    setSuccess("");
    if (!file) return;
    try {
      if (file.size > MAX_IP_CSV_BYTES) {
        throw new IpWhitelistCsvError("CSV maksimal 128 KB.");
      }
      setRows(parseIpWhitelistCsv(await file.text()));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Format CSV tidak valid.");
    }
  }

  async function importRows() {
    if (busy || !rows.length || rows.length > MAX_IP_CSV_ROWS) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const response = await fetch(
        `/api/v1/stakeholders/${encodeURIComponent(stakeholderId)}/ip-assets/import`,
        {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ rows }),
        },
      );
      const json = await response.json() as {
        data?: { imported?: number };
        error?: { message?: string };
      };
      if (!response.ok || !json.data) {
        throw new Error(json.error?.message ?? "Impor IP gagal.");
      }
      setSuccess(json.data.imported + " IP berhasil dikaitkan ke stakeholder ini. Status pengajuan: Menunggu.");
      setRows([]);
      if (picker.current) picker.current.value = "";
      onImported();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impor IP gagal.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="documents-upload-area">
      <div className="documents-upload-trigger">
        <button type="button" className="action-button secondary"
          disabled={busy}
          onClick={() => { setOpen(current => !current); setError(""); }}>
          <Icon name="upload" />
          {open ? "Tutup Impor IP" : "Impor CSV IP Whitelist"}
        </button>
      </div>
      {open ? (
        <div className="documents-upload-form">
          <strong>Impor daftar IP untuk stakeholder ini</strong>
          <p>Kolom wajib hanya <code>ip_cidr</code>. Nama aset, domain, lingkungan, tujuan, klasifikasi, dan catatan bersifat opsional.</p>
          <p>File CSV diolah menjadi catatan inventaris PostgreSQL; tidak disimpan ke Nextcloud. Setiap IP akan ditautkan ke stakeholder yang sedang dibuka.</p>
          <a className="action-button secondary" download="template-ip-whitelist.csv"
            href={"data:text/csv;charset=utf-8," + encodeURIComponent(IP_CSV_TEMPLATE)}>
            <Icon name="download" />Unduh Template CSV
          </a>
          <label className="field">Pilih CSV (maksimum 50 IP; 128 KB)
            <input ref={picker} type="file" accept=".csv,text/csv"
              disabled={busy} onChange={event => void selectCsv(event.target.files?.[0] ?? null)} />
          </label>
          <p className="documents-upload-warning">
            Impor hanya mendaftarkan IP dan membuat pengajuan whitelist berstatus Menunggu.
            Status Disetujui harus berasal dari keputusan whitelist resmi, bukan dari file CSV.
          </p>
          {rows.length ? (
            <>
              <p role="status">{rows.length} IP siap diimpor (semua baris akan dibatalkan jika satu bermasalah).</p>
              <ul>{rows.slice(0, 3).map((row, index) => (
                <li key={index}>{row.ip_cidr} — {row.label}</li>
              ))}</ul>
              <button className="action-button" type="button" disabled={busy}
                onClick={() => void importRows()}>
                <Icon name="check-circle" />{busy ? "Mengimpor..." : "Simpan " + rows.length + " IP"}
              </button>
            </>
          ) : null}
        </div>
      ) : null}
      {error ? <p role="alert" className="documents-error">{error}</p> : null}
      {success ? <p role="status" className="documents-success">{success}</p> : null}
    </div>
  );
}
