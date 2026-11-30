"use client";
import { masterBadgeTones, resolveBadgeTone, type MasterBadgeTone } from "@/modules/reference/master-data-style";

export function MasterDataStyleFields({ name, alias, onAliasChange, tone, onToneChange, defaultTone, code }: {
  name: string; alias: string; onAliasChange: (value: string) => void;
  tone: string; onToneChange: (value: string) => void; defaultTone: MasterBadgeTone; code?: string;
}) {
  return (
    <>
      <label className="field">Alias impor (opsional)
        <input value={alias} maxLength={64} pattern="[A-Za-z][A-Za-z0-9_]{1,63}"
          placeholder={code || "Contoh: PDK"} onChange={event => onAliasChange(event.target.value.toUpperCase())} />
        <small>Gunakan huruf, angka dan garis bawah; 2–64 karakter. Alias sebelumnya tetap dikenali. ID dan kode teknis tidak berubah.</small>
      </label>
      <fieldset className="master-badge-picker">
        <legend>Warna badge</legend>
        <div className="master-badge-options">
          <button type="button" aria-pressed={tone === ""} className="master-badge-option"
            onClick={() => onToneChange("")}>Default</button>
          {masterBadgeTones.map(option => (
            <button key={option.value} type="button" aria-pressed={tone === option.value}
              className="master-badge-option" onClick={() => onToneChange(option.value)}>
              <span className={`sector-badge sector-badge-${option.value}`}>{option.label}</span>
            </button>
          ))}
        </div>
        <div className="master-badge-preview">
          <small>Pratinjau</small>
          <span className={`sector-badge sector-badge-${resolveBadgeTone(tone, defaultTone)}`}>{name.trim() || "Nama pilihan"}</span>
        </div>
      </fieldset>
    </>
  );
}
export function ImportAliasDetails({ code, importAlias }: { code: string; importAlias?: string | null }) {
  return <details className="admin-legacy-reference"><summary>Referensi impor</summary>
    <code>{importAlias || code}</code>
    {importAlias && importAlias !== code ? <small className="admin-description">Kode teknis: {code}</small> : null}
  </details>;
}
