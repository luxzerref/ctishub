"use client";
import { masterBadgeTones, resolveBadgeTone, type MasterBadgeTone } from "@/modules/reference/master-data-style";

export function MasterDataStyleFields({ name, alias, onAliasChange, tone, onToneChange, defaultTone }: {
  name: string; alias: string; onAliasChange: (value: string) => void;
  tone: string; onToneChange: (value: string) => void; defaultTone: MasterBadgeTone;
}) {
  return (
    <>
      <label className="field">Alias impor (opsional)
        <input value={alias} maxLength={64} pattern="[A-Za-z][A-Za-z0-9_]{1,63}"
          placeholder="Contoh: PDK" onChange={event => onAliasChange(event.target.value.toUpperCase())} />
        <small>Gunakan huruf, angka dan garis bawah; 2–64 karakter. Jika kosong, gunakan nama pilihan yang unik saat impor. Alias sebelumnya tetap dikenali.</small>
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
export function ImportAliasDetails({ name, importAlias }: { name: string; importAlias?: string | null }) {
  return <details className="admin-legacy-reference"><summary>Referensi impor</summary>
    <code>{importAlias || name}</code>
    {!importAlias ? <small className="admin-description">Gunakan nama yang unik atau atur alias impor melalui Edit.</small> : null}
  </details>;
}
