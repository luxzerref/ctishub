"use client";
import { useEffect, useState } from "react";
import { CtisNotice } from "@/components/ui/ctis-notice";
import { CtisButton } from "@/components/ui/ctis-actions";
import { DocumentNdaForm } from "@/components/stakeholders/stakeholder-related-forms";
import type { StakeholderNdaDto } from "@/modules/stakeholders/read";
export function DocumentNdaEditor({ documentId, stakeholders, canCreate, canUpdate, onSaved }: {
  documentId: string; stakeholders: readonly { id: string; name: string }[];
  canCreate: boolean; canUpdate: boolean; onSaved: () => void;
}) {
  const [stakeholderId, setStakeholderId] = useState(stakeholders.length === 1 ? stakeholders[0].id : "");
  const [records, setRecords] = useState<StakeholderNdaDto[] | null>(null);
  const [choice, setChoice] = useState("");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    setRecords(null); setChoice(""); setError("");
    if (!stakeholderId) return;
    const controller = new AbortController();
    fetch("/api/v1/stakeholders/" + encodeURIComponent(stakeholderId) + "/ndas", { cache: "no-store", credentials: "same-origin", signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error("Catatan NDA tidak dapat dibaca.");
        const json = await response.json() as { data: StakeholderNdaDto[] };
        if (!controller.signal.aborted) {
          const relevant = json.data.filter(record => record.document_id === documentId || !record.document_id);
          setRecords(relevant);
          setChoice(relevant.find(record => record.document_id === documentId)?.id ?? (canCreate && !relevant.length ? "new" : ""));
        }
      }).catch(cause => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Gagal memuat metadata NDA."); });
    return () => controller.abort();
  }, [stakeholderId, documentId, retry, canCreate]);
  const existing = records?.find(record => record.document_id === documentId);
  const legacy = records?.filter(record => !record.document_id) ?? [];
  const selected = records?.find(record => record.id === choice);
  const show = !!records && (existing ? canUpdate && !!selected : choice === "new" ? canCreate : !!selected && canUpdate);
  return <section className="panel" aria-label="Edit metadata perjanjian NDA">
    <div className="panel-head"><div><h2>Metadata Perjanjian NDA/PKS</h2><p>Isi metadata per stakeholder terkait. Simpan terpisah dari metadata arsip.</p></div></div>
    <div className="nda-document-editor-body">
      {!stakeholders.length ? <CtisNotice tone="info">Kaitkan stakeholder dan simpan metadata arsip terlebih dahulu, lalu buka Edit Metadata kembali.</CtisNotice> : <>
        <label className="field">Stakeholder terkait
          <select value={stakeholderId} onChange={event => { setRecords(null); setChoice(""); setStakeholderId(event.target.value); }}>
            <option value="">Pilih stakeholder</option>
            {stakeholders.map(stakeholder => <option key={stakeholder.id} value={stakeholder.id}>{stakeholder.name}</option>)}
          </select>
        </label>
        {stakeholderId && !records && !error ? <p role="status">Memuat metadata perjanjian...</p> : null}
        {error ? <><CtisNotice tone="error">{error}</CtisNotice><CtisButton intent="neutral" onClick={() => setRetry(value => value + 1)}>Muat ulang</CtisButton></> : null}
        {records && !existing ? <label className="field">Catatan perjanjian
          <select value={choice} onChange={event => setChoice(event.target.value)}>
            <option value="">Pilih tindakan</option>
            {canCreate ? <option value="new">Buat metadata perjanjian baru</option> : null}
            {canUpdate ? legacy.map(record => <option key={record.id} value={record.id}>Gunakan catatan lama: {record.nda_number}</option>) : null}
          </select>
          {legacy.length ? <small>Jika perjanjian sudah tercatat sebelumnya, gunakan catatan lama agar tidak ganda.</small> : null}
        </label> : null}
        {existing && !canUpdate ? <CtisNotice tone="info">Metadata sudah tercatat. Izin edit NDA diperlukan untuk mengubahnya.</CtisNotice> : null}
        {show ? <DocumentNdaForm key={stakeholderId + ":" + choice + ":" + retry} stakeholderId={stakeholderId}
          {...(selected ? { nda: selected } : {})} documentId={documentId} initiallyOpen
          onSaved={() => { setRetry(value => value + 1); onSaved(); }} /> : null}
      </>}
    </div>
  </section>;
}
