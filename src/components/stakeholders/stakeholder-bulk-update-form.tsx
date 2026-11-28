"use client";

import { useRef, useState } from "react";

import { CtisActionLink, CtisButton } from "@/components/ui/ctis-actions";
import { sectorSupervisorOptions } from "@/modules/stakeholders/sector-supervisors";
import { ctisLabelOptions } from "@/modules/stakeholders/ctis-labeling";
import { BULK_UPDATE_CLEAR, BULK_UPDATE_MAX_BYTES, BULK_UPDATE_MAX_ROWS, type BulkUpdatePreview } from "@/modules/stakeholders/bulk-update-contract";

type BulkUpdateResult = BulkUpdatePreview & { updated?: number; dry_run: boolean };

const validationLabels: Record<string, string> = {
  ID_DUPLICATE: "ID stakeholder berulang dalam file",
  ID_NOT_FOUND: "Stakeholder ID tidak tersedia / diarsipkan",
  CODE_MISMATCH: "Kode stakeholder tidak cocok dengan ID",
  VERSION_CONFLICT: "Data sudah berubah; unduh XLSX terbaru",
  INVALID_SECTOR: "Kode sektor tidak ditemukan atau sudah tidak aktif",
  INVALID_PARENT: "Kode organisasi induk tidak ditemukan",
  INVALID_FIELD_OR_DATE: "Isian, tanggal atau kode tidak valid",
  LABEL_SUPERVISOR_MISMATCH: "Jika Pembina Sektor diisi, Labeling CTIS harus sesuai. Kosongkan Pembina atau ganti label.",
};

const updateErrorLabels: Record<string, string> = {
  FORBIDDEN: "Akses memerlukan izin membaca, mengedit dan import stakeholder.",
  INVALID_ROWS: "Ada baris bermasalah. Tidak ada perubahan yang disimpan.",
  IMPORT_CONFLICT: "Data berubah atau ada konflik relasi. Unduh ulang XLSX dan pratinjau.",
  PREVIEW_REQUIRED: "File berubah sejak pratinjau. Jalankan pratinjau ulang.",
  TOO_MANY_ROWS_OR_COLUMNS: "Maksimal 250 stakeholder per file XLSX.",
  EXTRA_XLSX_COLUMNS: "Ada kolom tambahan di luar format XLSX sistem (hanya A–U, 21 kolom). Hapus kolom tambahan seperti V, lalu pratinjau ulang.",
  FORMULA_OR_OBJECT_NOT_ALLOWED: "Sel berisi formula, tautan atau format khusus yang tidak diizinkan.",
  INVALID_HEADERS: "Gunakan format XLSX yang diunduh dari sistem; jangan ubah kolom identitas.",
  INVALID_XLSX: "File Excel tidak dapat dibaca.",
  WRONG_TEMPLATE: "Sheet 'Update Stakeholder' tidak ditemukan.",
  FILE_TOO_LARGE: "File maksimal 2 MB.",
  XLSX_REQUIRED: "Gunakan format XLSX.",
};

export function StakeholderBulkUpdateForm({ onUpdated }: { onUpdated: () => void }) {
  const [batch, setBatch] = useState(1);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<BulkUpdatePreview | null>(null);
  const [report, setReport] = useState<BulkUpdateResult | null>(null);
  const [busy, setBusy] = useState<"preview" | "apply" | null>(null);
  const [error, setError] = useState("");
  const picker = useRef<HTMLInputElement>(null);

  async function submit(dryRun: boolean) {
    if (!file || busy) return;
    if (!dryRun && (!preview || preview.invalid || !preview.changed)) return;
    if (!dryRun && !window.confirm(
      `UPDATE SAJA ${preview?.changed ?? 0} stakeholder? Tidak membuat data baru. Semua baris akan dibatalkan jika ada konflik.`
    )) return;
    setBusy(dryRun ? "preview" : "apply");
    setError("");
    try {
      if (file.size > BULK_UPDATE_MAX_BYTES) throw new Error("FILE_TOO_LARGE");
      const data = new FormData();
      data.set("file", file);
      data.set("dry_run", String(dryRun));
      if (!dryRun && preview) data.set("preview_hash", preview.file_hash);
      const response = await fetch("/api/v1/stakeholders/bulk-update", {
        method: "POST", body: data, credentials: "same-origin", cache: "no-store",
      });
      const result = await response.json() as {
        data?: BulkUpdateResult;
        error?: { code?: string };
      };
      if (!response.ok || !result.data) {
        if (!dryRun) setPreview(null);
        throw new Error(result.error?.code ?? "UPDATE_FAILED");
      }
      if (dryRun) {
        setPreview(result.data);
        setReport(result.data);
      } else {
        setReport(result.data);
        setPreview(null);
        setFile(null);
        if (picker.current) picker.current.value = "";
        onUpdated();
      }
    } catch (cause) {
      const key = cause instanceof Error ? cause.message : "UPDATE_FAILED";
      setError(updateErrorLabels[key] ?? "Proses update gagal. Periksa file dan coba lagi.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="panel stakeholder-import-panel ctis-form-panel" aria-labelledby="stakeholder-bulk-title">
      <div className="panel-head">
        <div>
          <h2 id="stakeholder-bulk-title">Update Massal Stakeholder (XLSX)</h2>
          <p>Unduh data dari database → edit di Excel → pratinjau perubahan → update saja.</p>
          <p>Maksimal {BULK_UPDATE_MAX_ROWS} stakeholder per batch. Tidak membuat atau menghapus stakeholder.</p>
        </div>
      </div>
      <div className="stakeholder-import-templates">
        <label className="field">
          Nomor batch XLSX
          <input type="number" inputMode="numeric" min={1} max={100} step={1}
            aria-label="Batch data stakeholder"
            value={batch}
            onChange={event => setBatch(Math.min(100, Math.max(1, Number(event.target.value) || 1)))} />
        </label>
        <CtisActionLink intent="view" icon="download"
          href={`/api/v1/stakeholders/bulk-update?page=${batch}`}>
          Unduh XLSX Stakeholder
        </CtisActionLink>
      </div>
      <p className="stakeholder-readonly-note">
        Jangan ubah <code>stakeholder_id</code>, <code>code</code> atau <code>version</code>.
        Kosong berarti <strong>pertahankan data lama</strong>; tulis <code>{BULK_UPDATE_CLEAR}</code>
        untuk mengosongkan kolom opsional. Gunakan hanya kolom A–U (21 kolom);
        hapus kolom bantu setelah U sebelum unggah. File ekspor tidak mencakup NDA, IP whitelist, atau logo.
      </p>
      <p className="stakeholder-readonly-note">
        Pilihan Pembina Sektor: {sectorSupervisorOptions.map(item => item.code).join(", ")}.
        Nama lengkap tersedia pada sheet Petunjuk.
        Labeling CTIS: {ctisLabelOptions.map(item => item.name).join(", ")}.
        Pembina Sektor boleh kosong dengan label apa pun. Jika Pembina dipilih, label harus sesuai;
        khusus Internasional dan Lainnya, biarkan Pembina kosong.
      </p>
      <label className="field">
        Pilih XLSX yang sudah diedit (maks. 2 MB)
        <input ref={picker} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          disabled={busy !== null}
          onChange={event => {
            setFile(event.target.files?.[0] ?? null);
            setPreview(null);
            setReport(null);
            setError("");
          }} />
      </label>
      <div className="form-actions">
        <CtisButton intent="view" icon="search" busy={busy === "preview"}
          disabled={!file || busy !== null} onClick={() => void submit(true)}>
          {busy === "preview" ? "Memeriksa..." : "Pratinjau Update"}
        </CtisButton>
        <CtisButton intent="save" icon="check-circle" busy={busy === "apply"}
          disabled={!file || !preview || !!preview.invalid || !preview.changed || busy !== null}
          onClick={() => void submit(false)}>
          {busy === "apply" ? "Memperbarui..." : `Update ${preview?.changed ?? 0} Stakeholder`}
        </CtisButton>
      </div>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {report ? (
        <div className="stakeholder-import-report">
          <p role="status">
            {report.updated === undefined
              ? `Pratinjau: ${report.changed} berubah, ${report.unchanged} tetap, ${report.invalid} bermasalah.`
              : `Berhasil memperbarui ${report.updated} stakeholder. Tidak ada record baru.`}
          </p>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr>
                <th scope="col">Baris</th>
                <th scope="col">Kode</th>
                <th scope="col">Stakeholder</th>
                <th scope="col">Perubahan</th>
                <th scope="col">Validasi</th>
              </tr></thead>
              <tbody>{report.rows.map(row => (
                <tr key={row.row}>
                  <td>{row.row}</td>
                  <td>{row.code}</td>
                  <td>{row.name}</td>
                  <td>
                    {row.changes.length ? row.changes.map(change => (
                      <p key={change.field} className="stakeholder-bulk-diff">
                        <strong>{change.field}</strong>: {change.from || "—"} → {change.to || "(kosong)"}
                      </p>
                    )) : "Tidak berubah"}
                  </td>
                  <td>{row.errors.length
                    ? row.errors.map(item => validationLabels[item] ?? item).join(", ")
                    : row.status === "changed" ? "Siap diperbarui" : "Tidak berubah"}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </div>
      ) : null}
      {preview?.invalid ? (
        <p className="form-error" role="alert">
          Ada {preview.invalid} baris invalid. Perbaiki file dan jalankan pratinjau kembali.
          Seluruh update diblokir hingga semua baris valid.
        </p>
      ) : null}
    </section>
  );
}
