"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { Icon } from "@/components/ui/icon";
import {
  DocumentFileActions, type DocumentFileActionScopes,
} from "@/components/documents/document-file-actions";
import { DocumentRegistryEditor } from "@/components/documents/document-registry-editor";
import { NdaValidityBadge } from "@/components/stakeholders/nda-validity-badge";
import { DocumentNdaEditor } from "@/components/documents/document-nda-editor";
import { ndaStageLabels, ndaSelectionLabels } from "@/modules/stakeholders/nda-selection";
import { DocumentRelinkPanel } from "@/components/documents/document-relink-panel";
import { DocumentReplacementPanel } from "@/components/documents/document-replacement-panel";
import { registeredDocumentDetailHref } from "@/modules/documents/detail-links";
import { DocumentPdfPreview } from "@/components/documents/document-pdf-preview";
import type { DocumentRegistryScopes } from "@/components/documents/document-file-manager";
import type { DocumentUploadScopes } from "@/components/documents/document-uploader";
import type { DocumentManagedFile } from "@/modules/documents/registry-types";
import { resolveDocumentFolder, type DocumentFile } from "@/modules/documents/catalog";

type ListedFile = DocumentFile & Partial<Pick<DocumentManagedFile, "registry_status" | "registry">>;
type ProfileResponse = {
  data?: { file: DocumentManagedFile; metadata_enabled: boolean };
  error?: { message: string };
};
type DocumentDetailProps = {
  folderKey: string;
  fileName: string;
  initialFile: DocumentManagedFile | null;
  initialError: string | null;
  initialMetadataEnabled: boolean;
  registryScopes: DocumentRegistryScopes;
  uploadScopes: DocumentUploadScopes;
  fileActionScopes: DocumentFileActionScopes;
  canUpdateNda?: boolean;
};
function displaySize(value: number | null): string {
  if (value === null) return "—";
  if (value < 1024) return value + " B";
  return value < 1024 ** 2 ? (value / 1024).toFixed(1) + " KB"
    : (value / 1024 ** 2).toFixed(1) + " MB";
}
function displayDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "—" :
    date.toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta" });
}
function documentStatus(status?: string): string {
  switch (status) {
    case "linked": return "Terkait stakeholder/kegiatan";
    case "unlinked": return "Belum Dikaitkan";
    case "missing": return "File Tidak Ditemukan";
    case "unverified": return "Belum Diverifikasi";
    case "changed": return "Perlu Peninjauan";
    case "archiving": return "Sedang Diarsipkan";
    default: return "Belum Diregistrasi";
  }
}

export function DocumentDetail({
  folderKey, fileName, initialFile, initialError, initialMetadataEnabled,
  registryScopes, uploadScopes, fileActionScopes, canUpdateNda = false,
}: DocumentDetailProps) {
  const folder = resolveDocumentFolder(folderKey);
  // Server-rendered profile data is visible on first paint, without WebDAV.
  const [file, setFile] = useState<ListedFile | null>(initialFile);
  const [loadError, setLoadError] = useState(initialError ?? "");
  const [metadataEnabled, setMetadataEnabled] = useState(initialMetadataEnabled);
  const [refreshing, setRefreshing] = useState(false);
  const [verifyingFile, setVerifyingFile] = useState(false);
  const [verifyError, setVerifyError] = useState("");
  const [editing, setEditing] = useState(false);
  const [relinking, setRelinking] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const initialDocumentId = initialFile?.registry?.id;
  const [archivedMessage, setArchivedMessage] = useState("");
  const [feedback, setFeedback] = useState("");
  const [reload, setReload] = useState(0);

  const refresh = useCallback(() => setReload(value => value + 1), []);
  useEffect(() => {
    // Only refresh after the user saves metadata or repairs a link.
    // Never load the folder listing on page entry.
    if (reload === 0) return;
    const controller = new AbortController();
    async function updateMetadata() {
      setRefreshing(true);
      try {
        const response = await fetch(
          "/api/v1/documents/profile?folder=" + encodeURIComponent(folderKey) +
            "&file=" + encodeURIComponent(fileName) + (initialDocumentId ? "&document=" + encodeURIComponent(initialDocumentId) : ""),
          { signal: controller.signal, cache: "no-store", credentials: "same-origin" },
        );
        const json = await response.json() as ProfileResponse;
        if (!response.ok || !json.data) {
          throw new Error(json.error?.message ?? "Metadata dokumen belum bisa diperbarui.");
        }
        if (!controller.signal.aborted) {
          setFile(json.data.file);
          setMetadataEnabled(json.data.metadata_enabled);
          setLoadError("");
        }
      } catch (cause) {
        if (!controller.signal.aborted)
          setLoadError(cause instanceof Error ? cause.message : "Metadata dokumen gagal diperbarui.");
      } finally {
        if (!controller.signal.aborted) setRefreshing(false);
      }
    }
    void updateMetadata();
    return () => controller.abort();
  }, [folderKey, fileName, initialDocumentId, reload]);

  const canRead = fileActionScopes.viewEnabled &&
    !!folder && (folder.key === "nda-pks" ? fileActionScopes.ndaRead :
      folder.group === "stakeholder" ? fileActionScopes.stakeholderRead : fileActionScopes.internalRead);
  const canManage = registryScopes.enabled && metadataEnabled && registryScopes.canManage &&
    !!folder && (folder.key === "nda-pks" ? uploadScopes.nda :
      folder.group === "stakeholder" ? uploadScopes.stakeholder : uploadScopes.internal);
  const canArchive = canManage && fileActionScopes.archiveEnabled && !!folder &&
    (folder.key === "nda-pks" ? fileActionScopes.ndaWrite :
      folder.group === "stakeholder" ? fileActionScopes.stakeholderWrite : fileActionScopes.internalWrite);
  const canRelink = canManage && registryScopes.relinkEnabled &&
    (file?.registry_status === "missing" || file?.registry_status === "unverified" || file?.registry_status === "changed") && !!file.registry;
  const canReview = canManage && registryScopes.relinkEnabled && registryScopes.indexEnabled === true &&
    !!file?.registry && file.registry_status !== "archiving";
  // Unlike metadata edits/uploads, verification only reads the identity of
  // one Nextcloud file. Keep its CTA independent of upload and write grants.
  // The API still enforces administrator, metadata and category READ permissions.
  const canVerifyCategory = !!folder && (folder.key === "nda-pks" ? fileActionScopes.ndaRead :
    folder.group === "stakeholder" ? fileActionScopes.stakeholderRead : fileActionScopes.internalRead);
  const canShowVerification = registryScopes.enabled && metadataEnabled &&
    registryScopes.canManage && canVerifyCategory;
  const canVerifyFile = canShowVerification && registryScopes.indexEnabled === true &&
    file?.registry_status === "unverified" && !!file.registry;
  const healthy = file && !["missing", "changed", "archiving"].includes(file.registry_status ?? "");
  const isPdf = file?.name.toLowerCase().endsWith(".pdf");
  const canEdit = canManage && healthy;
  const registry = file?.registry;
  const canEditAgreement = folderKey === "nda-pks" && !!healthy && !!registry && registryScopes.enabled && metadataEnabled && registryScopes.canManage && fileActionScopes.ndaRead && (uploadScopes.nda || canUpdateNda);
  const listHref = "/documents?folder=" + encodeURIComponent(folderKey);

  async function verifyFile() {
    if (!file || !file.registry || !canVerifyFile || verifyingFile) return;
    setVerifyingFile(true);
    setVerifyError("");
    setFeedback("");
    try {
      const response = await fetch("/api/v1/documents/nextcloud/verify", {
        method: "POST", cache: "no-store", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          folder_key: folderKey,
          file_name: file.name,
          document_id: file.registry.id,
          expected_revision: file.registry.revision,
        }),
      });
      const json = await response.json() as { error?: { message: string } };
      if (!response.ok) {
        throw new Error(json.error?.message ?? "Verifikasi file tidak berhasil.");
      }
      setFeedback("Identitas File ID dan ETag Nextcloud berhasil dicocokkan. " +
        "Metadata dan hubungan stakeholder tidak diubah.");
      refresh();
    } catch (cause) {
      setVerifyError(cause instanceof Error ? cause.message : "Verifikasi file gagal.");
    } finally {
      setVerifyingFile(false);
    }
  }

  return (
    <div className="document-profile">
      <p className="stakeholder-back">
        <Link href={listHref}><Icon name="arrow-left" /> Kembali ke Pusat Dokumen</Link>
      </p>
      {archivedMessage ? (
        <section className="panel document-profile-notice" role="status">
          <Icon name="check-circle" />
          <div><strong>Dokumen telah diarsipkan</strong>
            <p>{archivedMessage}</p><Link href={listHref}>Kembali ke daftar dokumen</Link>
          </div>
        </section>
      ) : loadError && !file ? (
        <section className="panel document-profile-notice" role="alert">
          <strong>{loadError}</strong><button className="action-button secondary" onClick={refresh}>Coba Lagi</button>
        </section>
      ) : !file ? (
        <section className="panel document-profile-notice">
          <strong>Dokumen tidak ditemukan dalam folder ini.</strong>
          <p>File mungkin sudah dipindahkan. Buka Pusat Dokumen untuk memeriksa kategori.</p>
          <Link href={listHref}>Kembali ke Pusat Dokumen</Link>
        </section>
      ) : (
        <>
          {refreshing ? <p className="documents-index-state" role="status">
            Memperbarui metadata PostgreSQL tanpa menunggu pratinjau PDF...
          </p> : null}
          {loadError ? <p className="documents-error" role="alert">{loadError}</p> : null}
          <section className="panel document-profile-identity" aria-labelledby="document-profile-title">
            <div className="document-profile-icon"><Icon name="file" /></div>
            <div className="document-profile-heading">
              <small>PROFIL DOKUMEN · {folder?.groupLabel}</small>
              <h2 id="document-profile-title">{registry?.title || file.name}</h2>
              <p>{file.name}</p>
              <div className="document-profile-statuses" aria-label="Status dokumen">
                <span className={"documents-registry-status status-" + (file.registry_status ?? "unregistered")}>
                  {file.registry_status === "unverified" ? "File: Belum Diverifikasi"
                    : file.registry_status === "linked" || file.registry_status === "unlinked"
                      ? "File: Sesuai Indeks" : documentStatus(file.registry_status)}
                </span>
                {registry ? (
                  <span className="documents-relations-status">
                    <Icon name="users" />
                    {registry.stakeholders.length || registry.activities.length
                      ? "Relasi: " + registry.stakeholders.length + " stakeholder, " +
                        registry.activities.length + " kegiatan"
                      : "Relasi: Belum Dikaitkan"}
                  </span>
                ) : null}
              </div>
            </div>
            <div className="document-profile-header-actions">
              {canEdit || canEditAgreement ? (
                <button type="button" className="action-button secondary"
                  onClick={() => { setEditing(current => !current); setRelinking(false); setReviewing(false); }}>
                  <Icon name="pencil" />{registry ? "Edit Metadata" : "Registrasi Metadata"}
                </button>
              ) : null}
              {canShowVerification && file.registry_status === "unverified" && registry ? (
                <div className="documents-verify-cta">
                  <button type="button" className="action-button secondary"
                    disabled={!canVerifyFile || verifyingFile} onClick={() => void verifyFile()}
                    title={canVerifyFile
                      ? "Periksa identitas satu file langsung ke Nextcloud; tidak membaca seluruh folder"
                      : "Indeks dokumen belum diaktifkan di server. Aktifkan setelah migrasi QA."}>
                    <Icon name="check-circle" />
                    {verifyingFile ? "Memverifikasi..." : "Verifikasi File"}
                  </button>
                  {!registryScopes.indexEnabled ? (
                    <small className="documents-verify-disabled">
                      Indeks dokumen belum aktif di server QA.
                    </small>
                  ) : null}
                </div>
              ) : null}
              {canRelink ? <button type="button" className="action-button secondary"
                onClick={() => { setRelinking(current => !current); setEditing(false); setReviewing(false); }}>
                <Icon name="refresh-cw" />Perbaiki Tautan
              </button> : null}
              {canReview ? <button type="button" className="action-button secondary"
                onClick={() => { setReviewing(current => !current); setEditing(false); setRelinking(false); }}>
                <Icon name="refresh-cw" />Tinjau Versi / Pengganti
              </button> : null}
              <DocumentFileActions folderKey={folderKey} file={file}
                allowRead={canRead && !!healthy}
                allowArchive={canArchive}
                showPreview={false}
                onArchived={message => {
                  setEditing(false);
                  setRelinking(false);
                  setReviewing(false);
                  setArchivedMessage(message);
                }} />
            </div>
          </section>

          {feedback ? <p className="documents-success" role="status">{feedback}</p> : null}
          {verifyError ? <p className="documents-error" role="alert">{verifyError}</p> : null}
          {editing && canEditAgreement && registry ? <DocumentNdaEditor key={registry.id}
            documentId={registry.id} stakeholders={registry.stakeholders} canCreate={uploadScopes.nda} canUpdate={canUpdateNda}
            onSaved={() => { setFeedback("Metadata perjanjian NDA berhasil disimpan."); refresh(); }} /> : null}
          {editing && canEdit ? (
            <DocumentRegistryEditor key={file.name + ":" + (registry?.revision ?? 0)}
              folderKey={folderKey} file={file as DocumentManagedFile}
              onClose={() => setEditing(false)} onSaved={() => {
                setEditing(false);
                setFeedback("Metadata dan hubungan stakeholder berhasil disimpan.");
                refresh();
              }} />
          ) : null}
          {relinking && canRelink ? (
            <DocumentRelinkPanel key={registry?.id} file={file as DocumentManagedFile}
              onClose={() => setRelinking(false)} onSaved={() => {
                setRelinking(false);
                if (registry) window.location.assign(registeredDocumentDetailHref(registry.id));
              }} />
          ) : null}

          {reviewing && canReview && registry ? (
            <DocumentReplacementPanel key={registry.id + ":" + registry.revision} folderKey={folderKey}
              file={file as DocumentManagedFile} onClose={() => setReviewing(false)}
              onSaved={() => {
                setReviewing(false);
                setFeedback("Versi baru tercatat. Metadata dan relasi tetap dipertahankan.");
                refresh();
              }} />
          ) : null}

          <div className="document-profile-content">
            <section className="panel document-profile-view" aria-labelledby="document-preview-title">
              <div className="panel-head"><div>
                <h2 id="document-preview-title">Pratinjau Dokumen</h2>
                <p>File tersimpan di Nextcloud dan ditampilkan melalui JUSTCTIS HUB.</p>
              </div></div>
              {isPdf && canRead && healthy ? (
                <DocumentPdfPreview key={registry?.revision ?? 0} folderKey={folderKey} fileName={file.name} documentId={registry?.id} />
              ) : (
                <div className="document-profile-preview-empty">
                  <Icon name="file" />
                  <strong>{file.registry_status === "missing" ? "File tidak ditemukan di Nextcloud"
                    : file.registry_status === "changed" ? "File berubah, perlu pemeriksaan"
                    : file.registry_status === "archiving" ? "Dokumen sedang diarsipkan"
                    : !canRead ? "Pratinjau memerlukan izin administrator dokumen"
                    : "Pratinjau langsung tersedia untuk PDF"}</strong>
                  <p>{file.name.toLowerCase().endsWith(".pdf") ?
                    "Periksa lokasi atau hak akses sebelum membuka file."
                    : "Gunakan Unduh untuk membaca dokumen Office."}</p>
                </div>
              )}
            </section>
            <section className="panel document-profile-metadata" aria-labelledby="document-metadata-title">
              <div className="panel-head"><div>
                <h2 id="document-metadata-title">Metadata Dokumen</h2>
                <p>Identitas arsip dan hubungan di CTIS</p>
              </div></div>
              <dl className="document-profile-facts">
                <div><dt>Judul</dt><dd>{registry?.title ?? file.name}</dd></div>
                <div><dt>{folderKey === "nda-pks" ? "Referensi arsip (bukan nomor perjanjian)" : "Nomor Referensi"}</dt><dd>{registry?.reference_number ?? "—"}</dd></div>
                <div><dt>{folderKey === "nda-pks" ? "Tanggal arsip dokumen" : "Tanggal Dokumen"}</dt><dd>{registry?.document_date
                  ? displayDate(registry.document_date + "T12:00:00Z") : "—"}</dd></div>
                <div><dt>Kategori</dt><dd>{folder?.groupLabel} / {folder?.label}</dd></div>
                <div><dt>Jenis</dt><dd>{file.name.split(".").pop()?.toUpperCase() ?? "FILE"}</dd></div>
                <div><dt>Ukuran</dt><dd>{displaySize(file.size)}</dd></div>
                <div><dt>Terakhir Diubah</dt><dd>{displayDate(file.modifiedAt)}</dd></div>
                <div><dt>Klasifikasi</dt><dd>{registry?.classification ?? "—"}</dd></div>
                <div><dt>Revisi Metadata</dt><dd>{registry?.revision ?? "Belum diregistrasi"}</dd></div>
                <div><dt>Catatan</dt><dd>{registry?.notes ?? "—"}</dd></div>
              </dl>
              {folderKey === "nda-pks" && registry ? <div className="document-profile-relations">
                <h3>Metadata Perjanjian NDA/PKS</h3>
                <p className="document-profile-clarification">Metadata perjanjian dikelola di halaman ini melalui Edit Metadata. Profil stakeholder digunakan untuk memilih NDA utama. Metadata arsip tidak menentukan masa berlaku atau persetujuan.</p>
                {registry.stakeholders.length ? registry.stakeholders.map(stakeholder => {
                  const nda = registry.nda_agreements?.find(item => item.stakeholder_id === stakeholder.id);
                  return <article className="stakeholder-record-card" key={stakeholder.id}>
                    <div className="stakeholder-record-heading"><div><strong>{stakeholder.name}</strong>{nda ? <p>{ndaStageLabels[nda.agreement_stage ?? "unknown"]} · {ndaSelectionLabels[nda.selection_status ?? "unselected"]}</p> : null}</div><NdaValidityBadge status={nda?.validity_status ?? "missing"} days={nda?.validity_days ?? null} /></div>
                    {nda ? <dl className="stakeholder-record-facts">
                      <div><dt>Nomor BSSN</dt><dd>{nda.bssn_number ?? "—"}</dd></div>
                      <div><dt>Nomor stakeholder</dt><dd>{nda.stakeholder_number ?? "—"}</dd></div>
                      <div><dt>Penandatangan BSSN</dt><dd>{[nda.bssn_signer_name, nda.bssn_signer_title].filter(Boolean).join(" · ") || "—"}</dd></div>
                      <div><dt>Penandatangan stakeholder</dt><dd>{[nda.stakeholder_signer_name, nda.stakeholder_signer_title].filter(Boolean).join(" · ") || "—"}</dd></div>
                      <div><dt>Ditandatangani</dt><dd>{displayDate(nda.signed_at)}</dd></div>
                      <div><dt>Berlaku mulai</dt><dd>{displayDate(nda.effective_at)}</dd></div>
                      <div><dt>Berlaku hingga</dt><dd>{nda.validity_type === "indefinite" ? "Tanpa batas waktu" : nda.validity_type === "unknown" ? "Belum diketahui" : displayDate(nda.expires_at)}</dd></div>
                      <div><dt>Klasifikasi perjanjian</dt><dd>{nda.classification ?? "—"}</dd></div>
                    </dl> : <p>Belum ada metadata perjanjian yang dikaitkan ke file ini.</p>}
                    <Link className="action-button secondary" href={"/stakeholders/" + encodeURIComponent(stakeholder.id) + "?tab=nda&document=" + encodeURIComponent(registry.id)}>Pilih NDA utama di profil stakeholder</Link>
                  </article>;
                }) : <p>Kaitkan file ke stakeholder terlebih dahulu melalui Edit Metadata.</p>}
              </div> : null}
              {registry?.version_history?.length ? (
                <div className="document-profile-relations">
                  <h3>Riwayat Versi File</h3>
                  <p className="document-profile-clarification">Maksimal 20 versi terakhir. Riwayat ini mencatat identitas, bukan salinan file fisik. Waktu adalah waktu observasi.</p>
                  {registry.version_history.map(version => (
                    <div key={version.version_number}>
                      <strong>Versi {version.version_number}</strong>
                      <p>{displayDate(version.observed_at)} · File ID: {version.file_id ?? "—"} · {displaySize(version.size)}</p>
                    </div>
                  ))}
                </div>
              ) : null}
              <div className="document-profile-relations">
                <h3>Stakeholder Terkait</h3>
                {registry?.stakeholders.length ? registry.stakeholders.map(item => (
                  <Link key={item.id} href={"/stakeholders/" + encodeURIComponent(item.id) + "?tab=documents"}>
                    {item.code} · {item.name}
                  </Link>
                )) : <p>Belum dihubungkan ke stakeholder.</p>}
                <h3>Kegiatan Terkait</h3>
                {registry?.activities.length ? registry.activities.map(item => (
                  <span key={item.id}>{item.title}</span>
                )) : <p>Belum dihubungkan ke kegiatan.</p>}
                {registry?.stakeholders.length && folderKey === "nda-pks" ?
                  <p className="document-profile-clarification">
                    Dokumen NDA ini telah ditautkan, tetapi tidak otomatis menjadi catatan
                    persetujuan NDA formal. Status persetujuan dikelola terpisah.
                  </p> : null}
              </div>
              {canArchive && file.registry_status === "linked" ? (
                <p className="document-profile-clarification">
                  Hapus dinonaktifkan karena dokumen masih terkait stakeholder atau kegiatan.
                  Lepaskan hubungan melalui Edit Metadata jika memang perlu diarsipkan.
                </p>
              ) : null}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
