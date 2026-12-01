/* eslint-disable @next/next/no-html-link-for-pages -- API file downloads use native anchor links. */
"use client";

import { useState } from "react";
import { CtisActionLink, CtisButton } from "@/components/ui/ctis-actions";

type ImportRow = { row: number; code: string | null; name: string | null; errors: string[] };
type ImportReport = {
  rows: ImportRow[];
  valid: number;
  invalid: number;
  created?: number;
  skipped?: number;
};

const errorLabels: Record<string, string> = {
  INVALID_BODY: "Baris tidak valid",
  INVALID_FIELD: "Format kolom tidak valid",
  INVALID_DATE_ORDER: "Mulai implementasi lebih awal dari pengajuan",
  INVALID_SECTOR: "Kode sektor tidak dikenal",
  REQUIRED_CLASSIFICATION: "Sektor dan jenis organisasi wajib diisi",
  INVALID_STAKEHOLDER_TYPE: "Kode jenis organisasi tidak valid (ORG001–ORG009)",
  INVALID_OWNERSHIP: "Kode kepemilikan tidak valid",
  INVALID_SUBSECTOR: "Subsektor tidak cocok dengan sektor",
  INVALID_PARENT: "Organisasi induk belum terdaftar",
  DUPLICATE_FILE_CODE: "Kode duplikat dalam file",
  DUPLICATE_FILE_NAME: "Nama duplikat dalam file",
  DUPLICATE_CODE: "Kode sudah digunakan",
  DUPLICATE_NAME: "Nama sudah digunakan",
  REQUIRED_FIELD: "Kolom wajib kosong atau tidak valid",
};

function errorMessage(code: string): string {
  const labels: Record<string, string> = {
    FILE_TOO_LARGE: "Ukuran file melebihi 2 MB.",
    TOO_MANY_ROWS: "File melebihi batas 500 baris.",
    IMPORT_DIMENSIONS_EXCEEDED: "File memiliki terlalu banyak baris atau kolom.",
    UNSUPPORTED_FILE: "Gunakan file CSV atau XLSX.",
    UNSUPPORTED_COLUMN: "Ada kolom yang tidak dikenali. Unduh template untuk melihat kolom yang didukung.",
    DUPLICATE_COLUMN: "Nama kolom tidak boleh berulang.",
    REQUIRED_COLUMN_MISSING: "Kolom name dan status wajib tersedia.",
    FORMULAS_NOT_ALLOWED: "File tidak boleh berisi formula atau macro.",
    INVALID_CELL_VALUE: "Gunakan nilai teks, angka, atau tanggal biasa tanpa formula dan tautan tersemat.",
    EMPTY_FILE: "File tidak memiliki baris data.",
    IMPORT_CONFLICT: "Data berubah setelah preview. Jalankan preview ulang.",
    FORBIDDEN: "Akun Anda belum memiliki permission import stakeholder.",
    UNAUTHORIZED: "Sesi login tidak valid. Silakan login ulang.",
  };
  return labels[code] ?? "File belum berhasil diproses. Periksa format lalu coba lagi.";
}

export function StakeholderImportForm({ onImported }: { onImported: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [busy, setBusy] = useState<"preview" | "import" | null>(null);
  const [error, setError] = useState("");

  async function submit(dryRun: boolean) {
    if (!file) {
      setError("Pilih file CSV atau XLSX terlebih dahulu.");
      return;
    }
    if (!dryRun && !window.confirm("Impor semua baris valid? Baris duplikat atau invalid akan dilewati.")) return;
    setBusy(dryRun ? "preview" : "import");
    setError("");
    try {
      const form = new FormData();
      form.set("file", file);
      form.set("dry_run", String(dryRun));
      const response = await fetch("/api/v1/stakeholders/import", { method: "POST", body: form });
      const body = await response.json() as {
        data?: ImportReport;
        error?: { code?: string };
      };
      if (!response.ok || !body.data) {
        setError(errorMessage(body.error?.code ?? ""));
        if (response.status === 403 || response.status === 401) setReport(null);
        return;
      }
      setReport(body.data);
      if (!dryRun) {
        setFile(null);
        onImported();
      }
    } catch {
      setError("Layanan tidak dapat dijangkau. Coba kembali.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section aria-labelledby="stakeholder-import-title" className="panel stakeholder-import-panel ctis-form-panel">
      <div className="panel-head">
        <div>
          <h2 id="stakeholder-import-title">Import stakeholder</h2>
          <p>CSV/XLSX, maksimum 500 baris dan 2 MB. Import ulang tidak menimpa data yang ada.</p>
          <p>ID stakeholder dibuat otomatis. Template lama yang memiliki kolom code tetap dapat digunakan.</p>
          <p>Wajib: nama, status, sektor IIV, dan jenis organisasi. Template XLSX memiliki sheet Panduan yang menjelaskan setiap kolom. Data asli Stakeholder dimulai pada baris 2.</p>
          <p>Kolom submitted_at dan implemented_at opsional: boleh isi tahun (2023) atau tanggal lengkap (2023-09-27). Tahun dipakai untuk rekap; tanggal lengkap disimpan jika tersedia.</p>
          <p>Kolom pembina_sektor dan labeling_ctis opsional. Gunakan nama unik atau referensi sesuai Master Data.
            Labeling CTIS harus sesuai Pembina jika Pembina diisi.</p>
        </div>
      </div>
      <div className="stakeholder-import-templates">
        <CtisActionLink intent="view" icon="download" href="/api/v1/stakeholders/import/template?format=xlsx">Unduh template XLSX</CtisActionLink>
        <CtisActionLink intent="view" icon="download" href="/api/v1/stakeholders/import/template?format=csv">Unduh template CSV</CtisActionLink>
      </div>
      <label className="field">
        File import
        <input
          accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={(event) => {
            setFile(event.currentTarget.files?.[0] ?? null);
            setReport(null);
            setError("");
          }}
          type="file"
        />
      </label>
      <div className="form-actions">
        <CtisButton intent="view" icon="search"
          busy={busy === "preview"} disabled={!file || busy !== null}
          onClick={() => void submit(true)}>
          {busy === "preview" ? "Memeriksa…" : "Preview / dry-run"}
        </CtisButton>
        <CtisButton intent="import" icon="upload"
          busy={busy === "import"}
          disabled={!file || busy !== null || !report || report.valid === 0}
          onClick={() => void submit(false)}>
          {busy === "import" ? "Mengimpor…" : `Import ${report?.valid ?? 0} baris valid`}
        </CtisButton>
      </div>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {report ? (
        <div aria-live="polite" className="stakeholder-import-report">
          <p role="status">
            {report.created !== undefined
              ? `${report.created} stakeholder dibuat; ${report.skipped ?? 0} baris dilewati.`
              : `Dry-run: ${report.valid} baris valid, ${report.invalid} baris perlu diperbaiki atau duplikat.`}
          </p>
          {(report.created ?? 0) > 0 ? (
            <div className="form-actions admin-import-destination">
              <CtisActionLink href="/stakeholders" intent="view" icon="eye">Buka Daftar Stakeholder</CtisActionLink>
            </div>
          ) : null}
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th scope="col">Baris</th><th scope="col">Nama</th><th scope="col">Hasil validasi</th></tr></thead>
              <tbody>
                {report.rows.map((row) => (
                  <tr key={row.row}>
                    <td>{row.row}</td>
                    <td>{row.name ?? "—"}</td>
                    <td>{row.errors.length ? row.errors.map((code) => errorLabels[code] ?? "Data invalid").join(", ") : "Valid"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </section>
  );
}
