"use client";
import { useEffect, useState } from "react";
import { CtisNotice } from "@/components/ui/ctis-notice";
import { CtisButton } from "@/components/ui/ctis-actions";
import { DocumentNdaFields } from "@/components/stakeholders/stakeholder-related-forms";
import type { StakeholderNdaDto } from "@/modules/stakeholders/read";
import type { DocumentRegistrySummary, DocumentStakeholderLink } from "@/modules/documents/registry-types";

function AgreementFields({ stakeholderId, documentId, record, canCreate, canUpdate }: {
  stakeholderId: string; documentId: string | null; record: DocumentRegistrySummary | null;
  canCreate: boolean; canUpdate: boolean;
}) {
  const [records, setRecords] = useState<StakeholderNdaDto[] | null>(null);
  const [choice, setChoice] = useState("");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    setRecords(null); setChoice(""); setError("");
    const controller = new AbortController();
    fetch("/api/v1/stakeholders/" + encodeURIComponent(stakeholderId) + "/ndas", { cache: "no-store", credentials: "same-origin", signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error("Catatan NDA tidak dapat dibaca.");
        const json = await response.json() as { data: StakeholderNdaDto[] };
        if (!controller.signal.aborted) {
          const relevant = json.data.filter(record => record.document_id === documentId || !record.document_id);
          setRecords(relevant);
          setChoice(relevant.find(item => documentId && item.document_id === documentId)?.id ?? (canCreate && !relevant.length ? "new" : ""));
        }
      }).catch(cause => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Gagal memuat metadata NDA."); });
    return () => controller.abort();
  }, [stakeholderId, documentId, retry, canCreate]);
  const existing = records?.find(item => documentId && item.document_id === documentId);
  const selected = records?.find(item => item.id === choice);
  const legacy = records?.filter(item => !item.document_id) ?? [];
  const ready = !!records && (existing ? canUpdate && !!selected : choice === "new" ? canCreate : !!selected && canUpdate) &&
    (!selected || !!selected.updated_at);
  return <>
    <input type="hidden" name="nda_mode" value={ready ? "agreement" : "blocked"} />
    {!records && !error ? <p role="status">Memuat metadata perjanjian...</p> : null}
    {error ? <><CtisNotice tone="error">{error}</CtisNotice><CtisButton intent="neutral" onClick={() => setRetry(value => value + 1)}>Muat ulang</CtisButton></> : null}
    {records && !existing ? <label className="field">Catatan perjanjian
      <select value={choice} onChange={event => {
        if (choice && !window.confirm("Ganti pilihan catatan? Isian NDA yang belum disimpan akan dibuang.")) return;
        setChoice(event.target.value);
      }}>
        <option value="">Pilih tindakan</option>
        {canCreate ? <option value="new">Buat metadata perjanjian baru</option> : null}
        {canUpdate ? legacy.map(item => <option key={item.id} value={item.id}>Gunakan catatan lama: {item.nda_number}</option>) : null}
      </select>
      {legacy.length ? <small>Gunakan catatan lama bila perjanjiannya sama, agar tidak membuat data ganda.</small> : null}
    </label> : null}
    {existing && !canUpdate ? <CtisNotice tone="info">Metadata sudah tercatat. Izin edit NDA diperlukan untuk mengubahnya. Pilih opsi arsip saja jika hanya mengubah metadata umum.</CtisNotice> : null}
    {selected && !selected.updated_at ? <CtisNotice tone="warning">Versi metadata belum tersedia. Muat ulang sebelum menyimpan.</CtisNotice> : null}
    {ready ? <div key={stakeholderId + ":" + choice + ":" + retry}>
      <input type="hidden" name="nda_stakeholder_id" value={stakeholderId} />
      <input type="hidden" name="nda_record_id" value={selected?.id ?? ""} />
      <input type="hidden" name="nda_expected_updated_at" value={selected?.updated_at ?? ""} />
      <DocumentNdaFields {...(selected ? { nda: selected } : {})}
        archiveReference={record?.reference_number ?? null}
        archiveClassification={record?.classification ?? null}
        archiveNotes={record?.notes ?? null} />
    </div> : null}
  </>;
}

/** Embedded fields, not a second editor/form. Stakeholder links are the
 * current parent form selection, including newly selected organizations. */
export function DocumentNdaEditor({ record, stakeholders, canCreate, canUpdate, canWriteRegistry }: {
  record: DocumentRegistrySummary | null; stakeholders: readonly DocumentStakeholderLink[];
  canCreate: boolean; canUpdate: boolean; canWriteRegistry: boolean;
}) {
  const [choice, setChoice] = useState<string | undefined>(stakeholders.length === 1 ? stakeholders[0].id : undefined);
  const soleStakeholderId = stakeholders.length === 1 ? stakeholders[0].id : undefined;
  useEffect(() => {
    if (choice === undefined && soleStakeholderId) setChoice(soleStakeholderId);
  }, [choice, soleStakeholderId]);
  const stakeholderId = choice === undefined ? soleStakeholderId ?? "" : stakeholders.some(item => item.id === choice) ? choice : "";
  function choose(next: string) {
    if (stakeholderId && next !== stakeholderId && !window.confirm("Ganti pilihan? Isian NDA yang belum disimpan akan dibuang.")) return;
    setChoice(next);
  }
  return <section className="nda-unified-section" aria-label="Metadata perjanjian NDA/PKS">
    <div className="nda-form-group-title">Metadata perjanjian NDA/PKS</div>
    <p>Nomor, penandatangan dan masa berlaku mengikuti stakeholder yang dipilih. Klasifikasi dan catatan umum diisi sekali pada informasi dokumen. Nilai lama yang identik pada perjanjian terpilih mengikuti perubahan field umum; nilai khusus yang berbeda tetap dipertahankan.</p>
    {stakeholders.length === 1 ? <div>
      <p><strong>Stakeholder terkait:</strong> {stakeholders[0].code} · {stakeholders[0].name}</p>
      {canWriteRegistry ? <CtisButton intent="neutral" onClick={() => choose(stakeholderId ? "" : stakeholders[0].id)}>
        {stakeholderId ? "Simpan arsip saja" : "Lengkapi metadata NDA"}
      </CtisButton> : !stakeholderId ? <CtisButton intent="view" onClick={() => choose(stakeholders[0].id)}>Lengkapi metadata NDA</CtisButton> : null}
    </div> : stakeholders.length > 1 ? <label className="field">Stakeholder untuk metadata NDA
      <select value={stakeholderId} onChange={event => choose(event.target.value)}>
        <option value="">{canWriteRegistry ? "Simpan arsip saja / pilih stakeholder" : "Pilih stakeholder"}</option>
        {stakeholders.map(item => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}
      </select>
      <small>Isi satu perjanjian per penyimpanan. Metadata stakeholder lain tidak diubah.</small>
    </label> : null}
    {!stakeholderId ? <>
      <input type="hidden" name="nda_mode" value={canWriteRegistry ? "archive" : "blocked"} />
      <CtisNotice tone="info">{stakeholders.length ? "Pilih stakeholder untuk melengkapi metadata perjanjian, atau simpan arsip saja." : "Tambahkan stakeholder pada bagian relasi di atas agar metadata NDA dapat diisi dalam penyimpanan yang sama."}</CtisNotice>
    </> : <AgreementFields key={stakeholderId} stakeholderId={stakeholderId} documentId={record?.id ?? null}
      record={record} canCreate={canCreate} canUpdate={canUpdate} />}
  </section>;
}
