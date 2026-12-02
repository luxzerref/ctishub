/* eslint-disable @next/next/no-html-link-for-pages -- Downloaded Excel/CSV files are API endpoints. */
"use client";

import { useState } from "react";

import { StakeholderImportForm } from "@/components/stakeholders/stakeholder-import-form";
import { Icon, type IconName } from "@/components/ui/icon";
import { CtisActionLink, CtisButton } from "@/components/ui/ctis-actions";
import { CtisNotice } from "@/components/ui/ctis-notice";

type Kind = "activities" | "vm-assets";
type Module = "stakeholders" | Kind;
type RowResult = { row: number; code: string | null; name: string | null; errors: string[] };
type ImportReport = {
  rows: RowResult[]; valid: number; invalid: number;
  dry_run: boolean; preview_token?: string; created?: number; skipped?: number;
};

const messages: Record<string, string> = {
  FILE_TOO_LARGE: "File melebihi batas 2 MB.",
  TOO_MANY_ROWS: "Batas maksimum 500 baris per file.",
  IMPORT_DIMENSIONS_EXCEEDED: "File berisi terlalu banyak baris atau kolom.",
  INVALID_FILE: "File tidak dapat dibaca. Coba unduh template baru.",
  EMPTY_FILE: "Spreadsheet tidak mengandung data.",
  ONLY_EXAMPLE_ROWS: "File hanya berisi contoh. Isi data asli mulai baris 3.",
  EXAMPLE_MARKER_MISMATCH: "Penanda contoh berubah sebagian. Biarkan baris contoh utuh, atau ganti judul/nama dan kosongkan row_type untuk data asli.",
  INVALID_ROW_TYPE: "row_type harus kosong atau DATA untuk data asli. CONTOH khusus baris contoh.",
  INVALID_VM_STATUS: "Pilih status VM: running, maintenance, stopped, atau active.",
  FORMULAS_NOT_ALLOWED: "Rumus Excel tidak diperbolehkan; tempel sebagai nilai.",
  INVALID_CELL_VALUE: "Sel mengandung nilai atau tautan yang tidak didukung.",
  UNSUPPORTED_FILE: "Gunakan file XLSX atau CSV.",
  UNSUPPORTED_COLUMN: "Ada kolom di luar daftar template.",
  DUPLICATE_COLUMN: "Kolom ganda tidak diperbolehkan.",
  REQUIRED_COLUMN_MISSING: "Kolom wajib tidak lengkap.",
  DUPLICATE_CODE: "Kode telah ada di database.",
  DUPLICATE_FILE_CODE: "Kode muncul lebih dari sekali di spreadsheet.",
  UNKNOWN_STAKEHOLDER: "ID atau nama stakeholder tidak dikenal, ambigu, atau telah diarsipkan.",
  AMBIGUOUS_STAKEHOLDER_REFERENCE: "Gunakan salah satu kolom stakeholder_ids, stakeholder_names, atau stakeholder_codes.",
  UNKNOWN_ACTIVITY_TYPE: "Jenis kegiatan belum aktif di Master Data.",
  UNKNOWN_REFERENCE: "Kode lingkungan, OS, atau hypervisor belum aktif.",
  INVALID_FIELD: "Data tidak sesuai validasi kolom.",
  INVALID_WIB_TIME: "Gunakan DD-MM-YYYY HH.mm WIB, misalnya 15-12-2026 09.00 WIB. Format lama tetap diterima.",
  REQUIRED_FIELD: "Isi seluruh kolom wajib sesuai template.",
  INVALID_DATE_ORDER: "Waktu selesai harus setelah waktu mulai.",
  INVALID_VCPU: "vCPU harus bilangan bulat positif.",
  INVALID_SOURCE_CODE: "Kode sumber wajib unik dan terdiri dari huruf/angka, titik, garis bawah atau minus.",
  INVALID_STAKEHOLDER_CODES: "Daftar kode stakeholder tidak sesuai format.",
  PREVIEW_REQUIRED: "Preview dahulu sebelum impor.",
  PREVIEW_EXPIRED_OR_CHANGED: "Preview kedaluwarsa atau file berubah. Jalankan preview ulang.",
  INVALID_PREVIEW_TOKEN: "Persetujuan preview tidak valid.",
  PREVIEW_CONTAINS_ERRORS: "Impor dibatalkan: masih ada baris duplikat atau tidak valid.",
  IMPORT_CONFLICT: "Data berubah setelah preview. Jalankan preview ulang.",
  IMPORT_WRITES_DISABLED: "Mode impor masih dikunci oleh operator server.",
  PREVIEW_SIGNING_UNAVAILABLE: "Konfigurasi penandatanganan preview belum siap.",
  FORBIDDEN: "Akun belum memiliki permission impor dan tambah data.",
  UNAUTHORIZED: "Silakan login ulang untuk melanjutkan.",
};

function labelFor(code: string): string {
  return messages[code] ?? "Kesalahan validasi (" + code + ").";
}

function SpreadsheetImportPanel({ kind }: { kind: Kind }) {
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [approvedToken, setApprovedToken] = useState("");
  const [busy, setBusy] = useState<"preview" | "import" | null>(null);
  const [error, setError] = useState("");

  const url = "/api/v1/admin/import/" + kind;
  const isActivity = kind === "activities";
  const destination = isActivity ? "/activities" : "/infrastructure";
  async function submit(preview: boolean) {
    if (!file) {
      setError("Pilih file XLSX atau CSV terlebih dahulu.");
      return;
    }
    if (!preview && (!report || report.invalid > 0 || !approvedToken)) {
      setError("Semua baris harus valid sebelum impor. Lakukan preview ulang.");
      return;
    }
    if (!preview && !window.confirm(
      "Impor " + report!.valid + " baris ke database CTIS? " +
      "Proses ini tidak menghapus data demo atau menimpa data yang sudah ada.",
    )) return;

    setBusy(preview ? "preview" : "import");
    setError("");
    try {
      const form = new FormData();
      form.set("file", file);
      form.set("dry_run", preview ? "true" : "false");
      if (!preview) form.set("preview_token", approvedToken);
      const response = await fetch(url, { method: "POST", body: form });
      const body = await response.json() as {
        data?: ImportReport; error?: { code?: string };
      };
      if (!response.ok || !body.data) {
        setError(labelFor(body.error?.code ?? "IMPORT_FAILED"));
        setApprovedToken("");
        return;
      }
      setReport(body.data);
      setApprovedToken(preview ? body.data.preview_token ?? "" : "");
      if (!preview) setFile(null);
    } catch {
      setError("Koneksi server bermasalah. Periksa jaringan lalu coba kembali.");
      setApprovedToken("");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section aria-labelledby={"import-" + kind} className="panel stakeholder-import-panel admin-panel">
      <div className="panel-head">
        <div>
          <h2 id={"import-" + kind}>{isActivity ? "Impor Kegiatan CTIS" : "Impor Inventaris VM"}</h2>
          <p>Impor massal CSV/XLSX, maksimal 500 baris dan 2 MB. Semua baris wajib valid sebelum impor.</p>
        </div>
      </div>
      <details className="admin-import-help">
        <summary><Icon name="file" /> Petunjuk kolom & batasan</summary>
        <p>Template XLSX: baca sheet Panduan untuk arti setiap kolom, contoh dan aturan pengisian. Baris 2 berwarna kuning adalah CONTOH dan tidak diimpor. Isi data asli mulai baris 3; biarkan row_type kosong. Gunakan dropdown untuk pilihan tetap dan Master Data. Unduh ulang template jika Master Data berubah.</p>
        <p>
          {isActivity
            ? "Wajib: nama kegiatan, jenis kegiatan, waktu mulai (DD-MM-YYYY HH.mm WIB), dan status. Waktu selesai, PIC, metode dan relasi stakeholder opsional. Gunakan nama/ID stakeholder terdaftar dipisahkan titik koma bila diperlukan."
            : "Isi nama VM, hostname bila ada, dan nama pilihan Master Data OS, hypervisor, lingkungan. Kode inventaris opsional; jangan unggah kredensial."}
        </p>
        {isActivity ? <p>Status: SCHEDULED = Terjadwal; ONGOING = Sedang berlangsung; COMPLETED = Selesai; CANCELLED = Dibatalkan. Status mengikuti kondisi kegiatan, bukan otomatis berdasarkan waktu.</p> : null}
      </details>
      <div className="stakeholder-import-templates">
        <CtisActionLink intent="view" icon="download" href={url + "?format=xlsx"}>Unduh template XLSX</CtisActionLink>
        <CtisActionLink intent="view" icon="download" href={url + "?format=csv"}>Unduh template CSV</CtisActionLink>
      </div>
      <label className="field">
        File impor
        <input
          accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={(event) => {
            setFile(event.target.files?.[0] ?? null);
            setReport(null);
            setApprovedToken("");
            setError("");
          }}
          type="file"
        />
      </label>
      <div className="form-actions">
        <CtisButton intent="view" icon="eye" busy={busy === "preview"} disabled={!file || busy !== null}
          onClick={() => void submit(true)}>
          {busy === "preview" ? "Memvalidasi..." : "Preview / Validasi"}
        </CtisButton>
        <CtisButton intent="import" icon="upload" busy={busy === "import"} disabled={!file || busy !== null ||
          !report || report.valid < 1 || report.invalid !== 0 || !approvedToken}
          onClick={() => void submit(false)}>
          {busy === "import" ? "Mengimpor..." : "Impor " + (report?.valid ?? 0) + " Baris Valid"}
        </CtisButton>
      </div>
      {error ? <CtisNotice tone="error">{error}</CtisNotice> : null}
      {report ? (
        <div aria-live="polite" className="stakeholder-import-report">
          <div className="admin-import-result-header">
            <p role="status">
              {report.created !== undefined
                ? report.created + " data berhasil diimpor. Tidak ada baris yang ditimpa."
                : "Hasil preview (baris CONTOH tidak dihitung). Impor hanya tersedia ketika seluruh baris data valid."}
            </p>
            <div className="admin-import-result-counts" aria-label="Hasil validasi">
              <span className="admin-import-valid">{report.valid} valid</span>
              <span className={report.invalid ? "admin-import-invalid" : "admin-import-valid"}>{report.invalid} perlu diperbaiki</span>
            </div>
          </div>
          {(report.created ?? 0) > 0 ? (
            <div className="form-actions admin-import-destination">
              <CtisActionLink href={destination} intent="view" icon="eye">
                {isActivity ? "Buka Daftar Kegiatan" : "Buka Inventaris VM"}
              </CtisActionLink>
            </div>
          ) : null}
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr>
                <th scope="col">Baris</th><th scope="col">Kode</th>
                <th scope="col">Nama</th><th scope="col">Hasil</th>
              </tr></thead>
              <tbody>
                {report.rows.map((row) => (
                  <tr key={row.row}>
                    <td>{row.row}</td><td>{row.code ?? "—"}</td>
                    <td>{row.name ?? "—"}</td>
                    <td>{row.errors.length
                      ? row.errors.map(labelFor).join("; ")
                      : "Valid"}
                    </td>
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

export function SpreadsheetMigrationCenter({
  canStakeholders, canActivities, canVmAssets,
}: {
  canStakeholders: boolean; canActivities: boolean; canVmAssets: boolean;
}) {
  const enabled: Module[] = [
    ...(canStakeholders ? ["stakeholders" as const] : []),
    ...(canActivities ? ["activities" as const] : []),
    ...(canVmAssets ? ["vm-assets" as const] : []),
  ];
  const [module, setModule] = useState<Module>(enabled[0] ?? "stakeholders");
  const tabs: Array<{ key: Module; label: string; hint: string; icon: IconName }> = [
    { key: "stakeholders", label: "Stakeholder", hint: "Organisasi", icon: "users" },
    { key: "activities", label: "Kegiatan", hint: "Agenda & jadwal", icon: "grid" },
    { key: "vm-assets", label: "Inventaris VM", hint: "Aset infrastruktur", icon: "shield" },
  ];

  return (
    <div className="admin-import-center">
      <section className="panel admin-panel">
        <div className="panel-head">
          <div>
            <h2>Migrasi Spreadsheet</h2>
            <p>Pusat impor data baru untuk Stakeholder, Kegiatan, dan Inventaris VM. Gunakan template, preview, lalu konfirmasi impor.</p>
          </div>
        </div>
        <nav aria-label="Pilih jenis impor" className="admin-import-tabs">
          {tabs.filter((tab) => enabled.includes(tab.key)).map((tab) => (
            <button
              aria-pressed={module === tab.key}
              className={module === tab.key ? "admin-import-tab active" : "admin-import-tab"}
              key={tab.key}
              onClick={() => setModule(tab.key)}
              type="button"
            >
              <Icon name={tab.icon} />
              <span><strong>{tab.label}</strong><small>{tab.hint}</small></span>
            </button>
          ))}
        </nav>
        <ol aria-label="Alur migrasi" className="admin-import-flow">
          <li>Template</li><li>Pilih File</li><li>Preview</li><li>Impor</li>
        </ol>
        <details className="admin-import-help admin-import-center-help">
          <summary><Icon name="file" /> Keamanan & prasyarat</summary>
          <p>
            Data yang berhasil diimpor langsung tersedia di menu operasional terkait saat dimuat ulang.
            Data demo tidak dihapus otomatis. Lakukan backup dan uji staging.
            Impor Kegiatan dan VM memerlukan aktivasi eksplisit operator server.
          </p>
        </details>
        {!enabled.length ? (
          <p>Belum ada permission impor untuk akun ini. Hubungi administrator hak akses.</p>
        ) : null}
      </section>
      {module === "stakeholders" && canStakeholders ? (
        <StakeholderImportForm onImported={() => undefined} />
      ) : null}
      {module === "activities" && canActivities ? <SpreadsheetImportPanel kind="activities" /> : null}
      {module === "vm-assets" && canVmAssets ? <SpreadsheetImportPanel kind="vm-assets" /> : null}
    </div>
  );
}
