"use client";
import Link from "next/link";
import { useState } from "react";
import { CtisButton } from "@/components/ui/ctis-actions";
import { CtisNotice } from "@/components/ui/ctis-notice";
import { NdaValidityBadge } from "@/components/stakeholders/nda-validity-badge";
import { ndaExpiryReminder } from "@/modules/stakeholders/nda-reminders";
import { ndaStageLabels, ndaSelectionLabels, primaryNdaEligibility } from "@/modules/stakeholders/nda-selection";
import type { StakeholderNdaDto } from "@/modules/stakeholders/read";
import type { StakeholderLinkedDocument } from "@/modules/documents/stakeholder-documents";
const detailHref = (id: string) => "/documents/detail?document=" + encodeURIComponent(id);
const date = (value: string | null) => value ? value.slice(0, 10).split("-").reverse().join("-") : "—";
export function StakeholderNdaSelection({ stakeholderId, records, documents, canViewDocuments, canSelect,
  documentsLoading, documentsError, onRetryDocuments, onSaved }: {
  stakeholderId: string; records: StakeholderNdaDto[]; documents: StakeholderLinkedDocument[];
  canViewDocuments: boolean; canSelect: boolean; documentsLoading: boolean; documentsError: boolean;
  onRetryDocuments: () => void; onSaved: () => void;
}) {
  const primary = records.find(record => record.selection_status === "primary");
  const [choice, setChoice] = useState<string | null>(primary?.id ?? null);
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const ndas = documents.filter(doc => doc.folder_key === "nda-pks");
  const byId = new Map(ndas.map(doc => [doc.id, doc]));
  const eligibility = (record: StakeholderNdaDto) => !record.document_id || !byId.has(record.document_id) ? "Dokumen terkait tidak tersedia."
    : primaryNdaEligibility({ documentId: record.document_id, agreementStage: record.agreement_stage ?? "unknown",
      effectiveAt: record.effective_at, expiresAt: record.expires_at, validityType: record.validity_type });
  const selected = records.find(record => record.id === choice);
  const canSave = canSelect && !documentsLoading && !documentsError && confirmed &&
    choice !== (primary?.id ?? null) && (choice === null || (!!selected && !eligibility(selected)));
  async function save() {
    if (!canSave || saving) return;
    setSaving(true); setError("");
    try {
      const response = await fetch("/api/v1/stakeholders/" + encodeURIComponent(stakeholderId) + "/ndas/primary", {
        method: "POST", credentials: "same-origin", cache: "no-store", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nda_id: choice, expected_primary_id: primary?.id ?? null, confirmed: true }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null) as { error?: { code?: string } } | null;
        throw new Error(result?.error?.code === "NDA_PRIMARY_CHANGED" ? "Pilihan NDA sudah berubah. Muat ulang profil sebelum memilih lagi."
          : "NDA tidak dapat dipilih. Periksa izin, status Final, masa berlaku, dan hubungan file.");
      }
      onSaved();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Gagal menyimpan pilihan."); }
    finally { setSaving(false); }
  }
  return <section className="panel" aria-labelledby="stakeholder-nda-title">
    <div className="panel-head"><div><h2 id="stakeholder-nda-title">NDA & Persetujuan</h2><p>Pilih satu NDA utama. Metadata perjanjian dikelola di Pusat Dokumen.</p></div></div>
    <div className="nda-document-editor-body">
      <CtisNotice tone={primary ? "info" : "warning"}>{primary ? "NDA utama: " + primary.nda_number : records.length ? "Belum ada NDA utama yang dipilih." : "Belum ada catatan perjanjian NDA formal."}
        {primary ? <span> · <NdaValidityBadge status={primary.validity_status} days={primary.validity_days} /></span> : null}</CtisNotice>
      {primary && primary.validity_status !== "pending" && ndaExpiryReminder(primary.expires_at) ? <CtisNotice tone={primary.validity_status === "expired" ? "error" : "warning"}>{ndaExpiryReminder(primary.expires_at)?.message}</CtisNotice> : null}
      {primary && canViewDocuments && !documentsLoading && !documentsError && (!primary.document_id || !byId.has(primary.document_id)) ? <CtisNotice tone="warning">File NDA utama tidak tersedia di daftar dokumen terkait. Periksa Pusat Dokumen; pilihan lama tetap tercatat.</CtisNotice> : null}
      {documentsLoading ? <p role="status">Memuat dokumen terkait...</p> : null}
      {documentsError ? <><CtisNotice tone="warning">Daftar dokumen belum tersedia.</CtisNotice><CtisButton intent="neutral" onClick={onRetryDocuments}>Muat ulang</CtisButton></> : null}
      {canSelect ? <div className="nda-primary-choice">
        <label className="field">NDA utama yang digunakan
          <select value={choice ?? ""} disabled={saving || documentsLoading || documentsError} onChange={event => { setChoice(event.target.value || null); setConfirmed(false); }}>
            <option value="">Tidak memilih NDA utama</option>
            {records.map(record => <option key={record.id} value={record.id} disabled={record.id !== primary?.id && !!eligibility(record)}>
              {record.document_id ? byId.get(record.document_id)?.title ?? record.nda_number : record.nda_number} · {ndaStageLabels[record.agreement_stage ?? "unknown"]}{record.id === primary?.id ? " · Utama saat ini" : ""}
            </option>)}
          </select>
        </label>
        {choice !== (primary?.id ?? null) ? <>
          <p>Perubahan pilihan tidak mengubah nomor, persetujuan, masa berlaku atau file. NDA utama sebelumnya akan menjadi historis.</p>
          {selected?.validity_status === "unknown" ? <CtisNotice tone="warning">Masa berlaku belum diketahui. Verifikasi isi perjanjian sebelum memilih.</CtisNotice> : null}
          <label className="documents-relink-verify"><input type="checkbox" checked={confirmed} disabled={saving} onChange={event => setConfirmed(event.target.checked)} />Saya mengonfirmasi pilihan NDA utama ini.</label>
        </> : null}
        <CtisButton intent="save" icon="check-circle" busy={saving} disabled={!canSave} onClick={() => void save()}>Simpan pilihan NDA utama</CtisButton>
      </div> : null}
      {error ? <CtisNotice tone="error">{error}</CtisNotice> : null}
    </div>
    <div className="stakeholder-record-list">
      {records.map(record => {
        const doc = record.document_id ? byId.get(record.document_id) : undefined;
        return <article className="stakeholder-record-card" key={record.id}>
          <div className="stakeholder-record-heading">
            <div><h3>{doc?.title ?? record.nda_number}</h3><p>{ndaStageLabels[record.agreement_stage ?? "unknown"]} · {ndaSelectionLabels[record.selection_status ?? "unselected"]}</p></div>
            <NdaValidityBadge status={record.validity_status} days={record.validity_days} />
          </div>
          <dl className="stakeholder-record-facts">
            <div><dt>Nomor BSSN</dt><dd>{record.bssn_number ?? "—"}</dd></div>
            <div><dt>Nomor stakeholder</dt><dd>{record.stakeholder_number ?? "—"}</dd></div>
            <div><dt>Berlaku hingga</dt><dd>{record.validity_type === "indefinite" ? "Tanpa batas waktu" : record.validity_type === "unknown" ? "Belum diketahui" : date(record.expires_at)}</dd></div>
            <div><dt>Dokumen</dt><dd>{record.document_id ? "Terhubung" : "Catatan lama belum dikaitkan"}</dd></div>
          </dl>
          {canViewDocuments && doc ? <Link className="action-button secondary" href={detailHref(doc.id)}>Lihat / Edit Metadata NDA</Link> : null}
          {canSelect && !documentsLoading && !documentsError && record.id !== primary?.id && eligibility(record) ? <p className="stakeholder-readonly-note">{eligibility(record)}</p> : null}
          {!record.document_id ? <p className="stakeholder-readonly-note">Buka dokumen NDA yang sesuai di Pusat Dokumen dan pilih catatan lama ini.</p> : null}
          <h4>Persetujuan</h4>
          {record.approvals.length ? <ul className="stakeholder-approval-list">{record.approvals.map(item => <li key={item.id}><strong>{item.decision}</strong><span>{item.action}{item.comment ? " — " + item.comment : ""}</span><time dateTime={item.created_at}>{date(item.created_at)}</time></li>)}</ul> : <p className="stakeholder-empty-inline">Belum ada persetujuan tercatat.</p>}
        </article>;
      })}
      {ndas.filter(doc => !records.some(record => record.document_id === doc.id)).map(doc => <article className="stakeholder-record-card" key={doc.id}>
        <div className="stakeholder-record-heading"><div><h3>{doc.title}</h3><p>Metadata perjanjian belum tercatat</p></div><NdaValidityBadge status="missing" /></div>
        <Link className="action-button secondary" href={detailHref(doc.id)}>Isi metadata di Pusat Dokumen</Link>
      </article>)}
    </div>
  </section>;
}
