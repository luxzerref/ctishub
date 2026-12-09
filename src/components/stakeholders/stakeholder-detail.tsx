"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { EmptyState } from "@/components/ui/empty-state";
import { CtisNotice } from "@/components/ui/ctis-notice";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingState } from "@/components/ui/loading-state";
import { StakeholderEditForm } from "@/components/stakeholders/stakeholder-edit-form";
import { StakeholderLinkedDocuments } from "@/components/stakeholders/stakeholder-linked-documents";
import { StakeholderDocumentUpload } from "@/components/stakeholders/stakeholder-document-upload";
import { StakeholderDocumentPicker } from "@/components/stakeholders/stakeholder-document-picker";
import { StakeholderIpCsvUpload } from "@/components/stakeholders/stakeholder-ip-csv-upload";
import { ndaExpiryReminder } from "@/modules/stakeholders/nda-reminders";
import { NdaValidityBadge } from "@/components/stakeholders/nda-validity-badge";
import { MasterDataBadge } from "@/components/stakeholders/master-data-badge";
import { dashboardCtisVisual } from "@/components/dashboard/dashboard-category-visual";
import { classificationName } from "@/modules/stakeholders/managed-classification";
import {
  stakeholderExactDate, stakeholderDatePrecisionUnknown, stakeholderYearDisplay,
  type StakeholderDatePrecision,
} from "@/modules/stakeholders/year";
import type { StakeholderLinkedDocument } from "@/modules/documents/stakeholder-documents";
import { useReferenceOptions } from "@/components/ui/reference-select";
import { getStakeholderDisplayParts, resolveStakeholderTypeLabel } from "@/modules/stakeholders/display";
import { StakeholderAvatar } from "@/components/stakeholders/stakeholder-avatar";
import { SectorBadge, getSectorTone } from "@/components/stakeholders/sector-badge";
import { Icon } from "@/components/ui/icon";
import {
  StakeholderCsirtForm,
  StakeholderIpAssetForm,
  StakeholderMilestoneForm,
  StakeholderNdaForm,
  StakeholderStatusSummaryForm,
} from "@/components/stakeholders/stakeholder-related-forms";
import type {
  StakeholderActivityDto,
  StakeholderIpAssetDto,
  StakeholderNdaDto,
  StakeholderOverviewDto,
  StakeholderProgressDto,
} from "@/modules/stakeholders/read";

const detailTabs = [
  { id: "overview", label: "Overview" },
  { id: "progress", label: "Progres Implementasi" },
  { id: "documents", label: "Dokumen" },
  { id: "nda", label: "NDA & Persetujuan" },
  { id: "assets", label: "Aset Whitelist" },
  { id: "activities", label: "Riwayat Aktivitas" },
] as const;

type TabId = (typeof detailTabs)[number]["id"];
type ResourceState<T> = { value: T | null; loading: boolean; error: boolean; retry: number };

function useStakeholderResource<T>(id: string, path: string, enabled: boolean): [ResourceState<T>, () => void] {
  const [state, setState] = useState<ResourceState<T>>({ value: null, loading: false, error: false, retry: 0 });
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    setState((current) => ({ ...current, loading: true, error: false }));
    fetch(`/api/v1/stakeholders/${encodeURIComponent(id)}/${path}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Stakeholder ${path} request failed.`);
        return (await response.json() as { data: T }).data;
      })
      .then((value) => {
        if (!controller.signal.aborted) setState((current) => ({ ...current, value, loading: false, error: false }));
      })
      .catch(() => {
        if (!controller.signal.aborted) setState((current) => ({ ...current, loading: false, error: true }));
      });
    return () => controller.abort();
  }, [enabled, id, path, state.retry]);

  return [state, () => setState((current) => ({ ...current, retry: current.retry + 1 }))];
}

function formatDate(value: string | null, withTime = false): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    ...(withTime ? { timeStyle: "short" as const } : {}),
    timeZone: "Asia/Jakarta",
  }).format(new Date(value));
}

function StakeholderDateSummary({
  value,
  precision = null,
}: {
  value: string | null;
  precision?: StakeholderDatePrecision;
}) {
  const fullDate = stakeholderExactDate(value, precision);
  return (
    <>
      <span>{stakeholderYearDisplay(value)}</span>
      {fullDate ? <small className="stakeholder-date-detail">Tanggal lengkap: {fullDate}</small> : null}
      {stakeholderDatePrecisionUnknown(value, precision) ? (
        <small className="stakeholder-date-detail">
          Tanggal lengkap pada catatan lama belum dikonfirmasi.
        </small>
      ) : null}
    </>
  );
}

function statusLabel(status: string): string {
  const labels: Record<string, string> = {
    active: "Aktif",
    expired: "Kadaluwarsa",
    in_progress: "Proses",
    queued: "Antrian",
    interested: "Minat",
    formed: "Sudah terbentuk",
    not_formed: "Belum terbentuk",
    verified: "Terverifikasi",
    verified_demo: "Terverifikasi · DEMO",
    unverified_demo: "Belum terverifikasi · DEMO",
    pending: "Menunggu",
    approved: "Disetujui",
    rejected: "Ditolak",
    not_requested: "Belum diajukan",
  };
  return labels[status] ?? status;
}

function ResourcePanel<T>({
  state,
  label,
  retry,
  children,
}: {
  state: ResourceState<T>;
  label: string;
  retry: () => void;
  children: (value: T) => ReactNode;
}) {
  if (state.loading) return <LoadingState label={label} lines={4} />;
  if (state.error) {
    return <ErrorState description="Bagian ini tidak dapat dimuat. Akses terbatas atau terjadi gangguan layanan." onRetry={retry} />;
  }
  if (state.value === null) return null;
  return <>{children(state.value)}</>;
}

export function StakeholderDetail({
  id,
  canUpdate = false,
  canArchive = false,
  canRestore = false,
  canManageProgress = false,
  canCreateNda = false,
  canUpdateNda = false,
  canViewLinkedDocs = false,
  canUploadNda = false,
  canUploadOther = false,
  canLinkNda = false,
  canLinkOther = false,
  canCreateIpAsset = false,
  canUpdateIpAsset = false,
  canUpdateCsirt = false,
}: {
  id: string;
  canUpdate?: boolean;
  canArchive?: boolean;
  canRestore?: boolean;
  canManageProgress?: boolean;
  canCreateNda?: boolean;
  canUpdateNda?: boolean;
  canViewLinkedDocs?: boolean;
  canUploadNda?: boolean;
  canUploadOther?: boolean;
  canLinkNda?: boolean;
  canLinkOther?: boolean;
  canCreateIpAsset?: boolean;
  canUpdateIpAsset?: boolean;
  canUpdateCsirt?: boolean;
}) {
  const searchParams = useSearchParams();
  const { options: organizationTypes, loading: organizationTypesLoading, error: organizationTypesError } =
    useReferenceOptions("organization_type");
  const { options: supervisors } = useReferenceOptions("sector_supervisor", undefined, true);
  const { options: ctisLabels } = useReferenceOptions("ctis_label", undefined, true);
  const requestedTab = searchParams.get("tab");
  const requestedNdaDocument = searchParams.get("document") ?? undefined;
  const visibleTabs = canViewLinkedDocs
    ? detailTabs : detailTabs.filter(tab => tab.id !== "documents");
  const activeTab: TabId = visibleTabs.find(({ id: tabId }) => tabId === requestedTab)?.id ?? "overview";
  const [stakeholderState, setStakeholderState] = useState<ResourceState<StakeholderOverviewDto>>({
    value: null, loading: true, error: false, retry: 0,
  });
  const [progress, retryProgress] = useStakeholderResource<StakeholderProgressDto>(id, "progress", activeTab === "progress");
  const [ndas, retryNdas] = useStakeholderResource<StakeholderNdaDto[]>(id, "ndas", activeTab === "nda");
  const [linkedDocs, retryLinkedDocs] = useStakeholderResource<StakeholderLinkedDocument[]>(
    id, "documents", canViewLinkedDocs && (activeTab === "nda" || activeTab === "documents"),
  );
  const [assets, retryAssets] = useStakeholderResource<StakeholderIpAssetDto[]>(id, "ip-assets", activeTab === "assets");
  const [activities, retryActivities] = useStakeholderResource<StakeholderActivityDto[]>(id, "activities", activeTab === "activities");
  const [notFound, setNotFound] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [archiveError, setArchiveError] = useState("");
  const [archiveBusy, setArchiveBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setStakeholderState((current) => ({ ...current, loading: true, error: false }));
    setNotFound(false);
    fetch(`/api/v1/stakeholders/${encodeURIComponent(id)}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (response.status === 404) {
          setNotFound(true);
          return null;
        }
        if (!response.ok) throw new Error("Stakeholder detail request failed.");
        return (await response.json() as { data: StakeholderOverviewDto }).data;
      })
      .then((value) => {
        if (!controller.signal.aborted) setStakeholderState({ value, loading: false, error: false, retry: 0 });
      })
      .catch(() => {
        if (!controller.signal.aborted) setStakeholderState((current) => ({ ...current, loading: false, error: true }));
      });
    return () => controller.abort();
  }, [id, stakeholderState.retry]);

  if (stakeholderState.loading) return <LoadingState label="Memuat profil stakeholder" lines={4} />;
  if (stakeholderState.error) {
    return <ErrorState description="Profil stakeholder tidak dapat dimuat. Silakan coba kembali." onRetry={() => setStakeholderState((state) => ({ ...state, retry: state.retry + 1 }))} />;
  }
  if (notFound || !stakeholderState.value) {
    return <EmptyState description="Data mungkin telah diarsipkan atau tidak tersedia." title="Stakeholder tidak ditemukan" />;
  }
  const stakeholder = stakeholderState.value;
  const displayName = getStakeholderDisplayParts(stakeholder.name, stakeholder.legal_name);
  const stakeholderTypeLabel = resolveStakeholderTypeLabel(stakeholder.stakeholder_type, organizationTypes, organizationTypesLoading, organizationTypesError);
  async function changeArchiveState(archived: boolean) {
    const confirmation = archived
      ? "Arsipkan stakeholder ini? Data tidak akan dihapus."
      : "Pulihkan stakeholder ini dari arsip?";
    if (!window.confirm(confirmation)) return;

    setArchiveBusy(true);
    setArchiveError("");
    try {
      const response = await fetch(`/api/v1/stakeholders/${encodeURIComponent(id)}/archive`, {
        method: archived ? "POST" : "DELETE",
      });
      if (!response.ok) {
        setArchiveError(response.status === 403
          ? "Akun Anda belum memiliki akses untuk mengubah status arsip."
          : "Status arsip belum berhasil diubah.");
        return;
      }
      setStakeholderState((current) => ({ ...current, retry: current.retry + 1 }));
    } catch {
      setArchiveError("Layanan tidak dapat dijangkau. Coba kembali.");
    } finally {
      setArchiveBusy(false);
    }
  }

  return (
    <>
      <p className="stakeholder-back">
        <Link href="/stakeholders"><Icon name="arrow-left" /> Kembali</Link>
      </p>
      <section aria-labelledby="stakeholder-detail-title" className="panel stakeholder-identity">
        <div className="stakeholder-profile-heading">
          <StakeholderAvatar large name={stakeholder.name} logoUrl={stakeholder.logo_url} />
          <div className="stakeholder-identity-copy">
            <span className="stakeholder-summary-eyebrow">PROFIL STAKEHOLDER</span>
            <h2 id="stakeholder-detail-title">{displayName.alias}</h2>
            {displayName.officialName ? <p className="stakeholder-official-name">{displayName.officialName}</p> : null}
            <div className="stakeholder-profile-meta">
              <SectorBadge sector={stakeholder.sector} />
              {stakeholder.is_demo ? <span className="stakeholder-demo-label">DEMO</span> : null}
            </div>
            {stakeholder.description ? <p className="stakeholder-profile-note">{stakeholder.description}</p> : null}
          </div>
        </div>
        <div className="stakeholder-identity-actions">
          <span className={`status-chip stakeholder-badge stakeholder-badge-${stakeholder.status}`}>{statusLabel(stakeholder.status)}</span>
          {!stakeholder.archived_at && canUpdate ? (
            <button
              aria-label={editOpen ? "Tutup formulir edit stakeholder" : "Edit stakeholder"}
              className="stakeholder-profile-icon-button"
              onClick={() => setEditOpen((current) => !current)}
              title={editOpen ? "Tutup Edit" : "Edit"}
              type="button"
            ><Icon name="pencil" /></button>
          ) : null}
          {!stakeholder.archived_at && canArchive ? (
            <button
              aria-label="Arsipkan stakeholder (bukan hapus permanen)"
              className="stakeholder-profile-icon-button stakeholder-profile-icon-danger"
              disabled={archiveBusy}
              onClick={() => void changeArchiveState(true)}
              title="Arsipkan (bukan hapus permanen)"
              type="button"
            ><Icon name="trash" /></button>
          ) : null}
          {stakeholder.archived_at && canRestore ? (
            <button className="action-button" disabled={archiveBusy} onClick={() => void changeArchiveState(false)} type="button">
              Pulihkan
            </button>
          ) : null}
        </div>
      </section>
      {stakeholder.archived_at ? <p className="stakeholder-archive-notice" role="status">Stakeholder ini berada di arsip.</p> : null}
      {archiveError ? <p className="form-error" role="alert">{archiveError}</p> : null}
      {editOpen && canUpdate && !stakeholder.archived_at ? (
        <StakeholderEditForm
          onCancel={() => setEditOpen(false)}
          onLogoChanged={(logoUrl) => setStakeholderState((current) => ({
            ...current,
            value: current.value ? { ...current.value, logo_url: logoUrl } : current.value,
          }))}
          onUpdated={() => {
            setEditOpen(false);
            setStakeholderState((current) => ({ ...current, retry: current.retry + 1 }));
          }}
          stakeholder={stakeholder}
        />
      ) : null}
      <nav aria-label="Bagian stakeholder" className="stakeholder-tabs">
        {visibleTabs.map((tab) => (
          <Link
            aria-current={activeTab === tab.id ? "page" : undefined}
            className={activeTab === tab.id ? "stakeholder-tab active" : "stakeholder-tab"}
            href={tab.id === "overview" ? `/stakeholders/${encodeURIComponent(id)}` : `/stakeholders/${encodeURIComponent(id)}?tab=${tab.id}`}
            key={tab.id}
          >
            {tab.label}
          </Link>
        ))}
      </nav>

      {activeTab === "overview" ? (
        <div className="stakeholder-overview-layout">
          <section aria-labelledby="stakeholder-main-info-title" className="panel">
            <div className="panel-head"><div><h2 id="stakeholder-main-info-title">Informasi Utama</h2><p>Ringkasan profil stakeholder</p></div></div>
            <dl className="stakeholder-detail-grid">
              <div><dt>Nama lengkap / resmi</dt><dd>{stakeholder.legal_name ?? "Belum diisi"}</dd></div>
              <div><dt>Sektor</dt><dd>{stakeholder.sector?.name ?? "Belum ditetapkan"}</dd></div>
              <div><dt>Pembina Sektor</dt><dd><MasterDataBadge label={classificationName(stakeholder.pembina_sektor, supervisors)} tone={supervisors.find(row => row.code === stakeholder.pembina_sektor)?.badgeTone} /></dd></div>
              <div><dt>Labeling CTIS</dt><dd><MasterDataBadge label={classificationName(stakeholder.labeling_ctis, ctisLabels)} tone={ctisLabels.find(row => row.code === stakeholder.labeling_ctis)?.badgeTone} fallback={dashboardCtisVisual(stakeholder.labeling_ctis).tone} /></dd></div>
              <div><dt>Jenis organisasi</dt><dd><MasterDataBadge label={stakeholderTypeLabel} tone={organizationTypes.find(row => row.code === stakeholder.stakeholder_type)?.badgeTone} /></dd></div>
              <div><dt>Kepemilikan</dt><dd><MasterDataBadge label={stakeholder.ownership_label ?? "Belum diisi"} tone={stakeholder.ownership_badge_tone} /></dd></div>
              <div><dt>Subsektor</dt><dd><MasterDataBadge label={stakeholder.industry_subsector_label ?? "Belum diisi"} tone={stakeholder.subsector_badge_tone} fallback={getSectorTone(stakeholder.sector?.code, stakeholder.sector?.name, stakeholder.sector?.badgeTone)} /></dd></div>
              <div><dt>Organisasi induk</dt><dd>{stakeholder.parent_stakeholder
                ? <Link href={`/stakeholders/${encodeURIComponent(stakeholder.parent_stakeholder.id)}`}>
                    {stakeholder.parent_stakeholder.name}
                  </Link>
                : "Belum diisi"}</dd></div>
              <div><dt>PIC</dt><dd>{stakeholder.pic_name ?? "—"}</dd></div>
              <div><dt>Tahun Pengajuan</dt><dd><StakeholderDateSummary value={stakeholder.submitted_at} precision={stakeholder.submitted_at_precision ?? null} /></dd></div>
              <div><dt>Tahun Mulai Implementasi</dt><dd><StakeholderDateSummary value={stakeholder.implemented_at} precision={stakeholder.implemented_at_precision ?? null} /></dd></div>
              <div className="stakeholder-description"><dt>Keterangan</dt><dd>{stakeholder.description ?? "Belum ada keterangan."}</dd></div>
            </dl>
          </section>
          <aside className="stakeholder-overview-side">
            <section aria-labelledby="stakeholder-status-summary-title" className="panel">
              <div className="panel-head"><div><h2 id="stakeholder-status-summary-title">Ringkasan Status</h2><p>Status tercatat di direktori</p></div></div>
              <dl className="stakeholder-status-summary">
                <div><dt>Status stakeholder</dt><dd><span className={`status-chip stakeholder-badge stakeholder-badge-${stakeholder.status}`}>{statusLabel(stakeholder.status)}</span></dd></div>
                <div><dt>Tahun Pengajuan</dt><dd><StakeholderDateSummary value={stakeholder.submitted_at} precision={stakeholder.submitted_at_precision ?? null} /></dd></div>
                <div><dt>Tahun Mulai Implementasi</dt><dd><StakeholderDateSummary value={stakeholder.implemented_at} precision={stakeholder.implemented_at_precision ?? null} /></dd></div>
              </dl>
              {canUpdate && !stakeholder.archived_at ? (
                <StakeholderStatusSummaryForm
                  key={`status-${stakeholderState.retry}`}
                  onSaved={() => setStakeholderState((current) => ({ ...current, retry: current.retry + 1 }))}
                  stakeholder={stakeholder}
                />
              ) : <p className="stakeholder-readonly-note">Perubahan memerlukan permission stakeholders:update.</p>}
            </section>
            <section aria-labelledby="stakeholder-csirt-title" className="panel">
              <div className="panel-head"><div><h2 id="stakeholder-csirt-title">CSIRT</h2><p>Status kesiapan tim</p></div></div>
              {stakeholder.access.csirt ? (
                stakeholder.csirt ? (
                  <>
                    <dl className="stakeholder-status-summary">
                      <div><dt>Tim</dt><dd>{stakeholder.csirt.team_name}</dd></div>
                      <div><dt>Status</dt><dd>{statusLabel(stakeholder.csirt.status)}</dd></div>
                      <div><dt>Kontak</dt><dd>{stakeholder.csirt.contact_name ?? "—"}</dd></div>
                      <div><dt>Verifikasi terakhir</dt><dd>{formatDate(stakeholder.csirt.last_verified_at)}</dd></div>
                    </dl>
                    {stakeholder.csirt.notes ? <p className="stakeholder-csirt-note">{stakeholder.csirt.notes}</p> : null}
                  </>
                ) : <p className="stakeholder-empty-inline">Belum ada informasi CSIRT.</p>
              ) : <p className="stakeholder-readonly-note">Informasi CSIRT memerlukan permission stakeholder-csirt:read.</p>}
              {stakeholder.access.csirt && canUpdateCsirt && !stakeholder.archived_at ? (
                <StakeholderCsirtForm
                  key={`csirt-${stakeholderState.retry}`}
                  csirt={stakeholder.csirt}
                  onSaved={() => setStakeholderState((current) => ({ ...current, retry: current.retry + 1 }))}
                  stakeholderId={id}
                />
              ) : null}
            </section>
          </aside>
        </div>
      ) : null}

      {activeTab === "progress" ? (
        <ResourcePanel state={progress} label="Memuat timeline implementasi" retry={retryProgress}>
          {(data) => data.workflow_instances.length || data.milestones.length || canManageProgress ? (
            <section aria-labelledby="stakeholder-progress-title" className="panel">
              <div className="panel-head"><div><h2 id="stakeholder-progress-title">Timeline Progres Implementasi</h2><p>Stage berasal dari workflow berversi; status demo ditandai dengan jelas.</p></div></div>
              {canManageProgress && !stakeholder.archived_at ? (
                <StakeholderMilestoneForm key={`new-${progress.retry}`} onSaved={retryProgress} stakeholderId={id} />
              ) : null}
              {data.milestones.length ? (
                <article className="stakeholder-workflow-card">
                  <h3>Milestone implementasi</h3>
                  <ol className="stakeholder-timeline">
                    {data.milestones.map((milestone) => (
                      <li key={`${milestone.id}-${progress.retry}`}>
                        <span className={`stakeholder-timeline-dot ${milestone.status === "completed" ? "complete" : "milestone"}`} />
                        <div className="stakeholder-timeline-content">
                          <strong>{milestone.title}</strong>
                          <p>{milestone.description ?? statusLabel(milestone.status)}{milestone.is_demo ? " · DEMO ONLY" : ""}</p>
                          <time dateTime={milestone.completed_at ?? milestone.due_at ?? undefined}>
                            {milestone.completed_at ? `Selesai ${formatDate(milestone.completed_at)}` : milestone.due_at ? `Target ${formatDate(milestone.due_at)}` : statusLabel(milestone.status)}
                          </time>
                          {canManageProgress && !stakeholder.archived_at ? (
                            <StakeholderMilestoneForm
                              key={`${milestone.id}-${progress.retry}`}
                              milestone={milestone}
                              onSaved={retryProgress}
                              stakeholderId={id}
                            />
                          ) : null}
                        </div>
                      </li>
                    ))}
                  </ol>
                </article>
              ) : null}
              {data.workflow_instances.map((instance) => (
                <article className="stakeholder-workflow-card" key={instance.id}>
                  <div className="panel-head"><div><h3>{instance.workflow_name} <small>v{instance.workflow_version}</small></h3><p>{instance.workflow_code} · {instance.status}{instance.is_demo ? " · DEMO ONLY" : ""}</p></div></div>
                  <p className="stakeholder-current-stage">Tahap saat ini: <strong>{instance.current_stage?.label ?? "Belum dipetakan"}</strong></p>
                  <ol className="stakeholder-timeline">
                    {instance.events.map((event) => (
                      <li key={event.id}>
                        <span className="stakeholder-timeline-dot" />
                        <div><strong>{event.stage_label}</strong><p>{event.action}</p><time dateTime={event.created_at}>{formatDate(event.created_at, true)}</time></div>
                      </li>
                    ))}
                  </ol>
                  {!instance.events.length ? <p className="stakeholder-empty-inline">Belum ada event workflow.</p> : null}
                </article>
              ))}
            </section>
          ) : <EmptyState description="Progress ditampilkan setelah instance workflow terhubung." title="Belum ada progres implementasi" />}
        </ResourcePanel>
      ) : null}

      {activeTab === "nda" ? (
        <ResourcePanel state={ndas} label="Memuat NDA dan persetujuan" retry={retryNdas}>
          {(data) => (
            <section aria-labelledby="stakeholder-nda-title" className="panel">
              <div className="panel-head"><div><h2 id="stakeholder-nda-title">NDA & Persetujuan</h2><p>Metadata perjanjian, masa berlaku dan keputusan yang tercatat</p></div></div>
              {requestedNdaDocument && !data.some(nda => nda.document_id === requestedNdaDocument) && data.length > 0 ? <CtisNotice tone="info">Jika perjanjian sudah tercatat, edit catatan yang ada dan pilih dokumen terkait. Jangan membuat catatan ganda.</CtisNotice> : null}
              {canCreateNda && !stakeholder.archived_at && (!canViewLinkedDocs || linkedDocs.value !== null || linkedDocs.error) ? <StakeholderNdaForm
                key={"new-" + ndas.retry + "-" + (linkedDocs.value ? "docs" : "loading") + "-" + (requestedNdaDocument ?? "")}
                onSaved={retryNdas} stakeholderId={id}
                {...(canViewLinkedDocs && linkedDocs.value && !linkedDocs.error ? { documents: linkedDocs.value } : {})}
                usedDocumentIds={data.flatMap(nda => nda.document_id ? [nda.document_id] : [])}
                {...(requestedNdaDocument ? { preferredDocumentId: requestedNdaDocument } : {})}
                initiallyOpen={!!requestedNdaDocument && data.length === 0 && !!linkedDocs.value} /> : null}
              {data.length ? <div className="stakeholder-record-list">{data.map((nda) => (
                <article className="stakeholder-record-card" key={`${nda.id}-${ndas.retry}`}>
                  <div className="stakeholder-record-heading"><div><h3>{nda.nda_number}</h3><p>{nda.is_demo ? "Data sintetis untuk demo" : nda.owner_name ?? "Pemilik dokumen tidak dicatat"}</p></div><NdaValidityBadge status={nda.validity_status} days={nda.validity_days} /></div>
                  {nda.validity_status !== "pending" && ndaExpiryReminder(nda.expires_at) ? (
                     <p className="stakeholder-readonly-note" role="status">
                       <strong>Pengingat masa berlaku: </strong>{ndaExpiryReminder(nda.expires_at)?.message}
                     </p>
                   ) : null}
                   <dl className="stakeholder-record-facts">
                     <div><dt>Nomor NDA BSSN</dt><dd>{nda.bssn_number ?? "—"}</dd></div>
                     <div><dt>Nomor NDA stakeholder</dt><dd>{nda.stakeholder_number ?? "—"}</dd></div>
                     <div><dt>Penandatangan BSSN</dt><dd>{[nda.bssn_signer_name, nda.bssn_signer_title].filter(Boolean).join(" · ") || "—"}</dd></div>
                     <div><dt>Penandatangan stakeholder</dt><dd>{[nda.stakeholder_signer_name, nda.stakeholder_signer_title].filter(Boolean).join(" · ") || "—"}</dd></div>
                     <div><dt>Ditandatangani</dt><dd>{formatDate(nda.signed_at)}</dd></div>
                     <div><dt>Berlaku mulai</dt><dd>{formatDate(nda.effective_at)}</dd></div>
                     <div><dt>Berlaku hingga</dt><dd>{nda.validity_type === "indefinite" ? "Tanpa batas waktu" : nda.validity_type === "unknown" ? "Belum diketahui" : formatDate(nda.expires_at)}</dd></div>
                     <div><dt>Dokumen terkait</dt><dd>{nda.document_id ? (canViewLinkedDocs ? <Link href={"/documents/detail?document=" + encodeURIComponent(nda.document_id)}>Lihat dokumen NDA/PKS</Link> : "Terhubung") : "Belum dikaitkan ke perjanjian"}</dd></div>
                     <div><dt>Referensi tambahan</dt><dd>{nda.document_reference ?? "—"}</dd></div>
                     <div><dt>Klasifikasi</dt><dd>{nda.classification ?? "—"}</dd></div>
                   </dl>
                  {nda.notes ? <p>{nda.notes}</p> : null}
                  <h4>Persetujuan</h4>
                  {nda.approvals.length ? <ul className="stakeholder-approval-list">{nda.approvals.map((approval) => <li key={approval.id}><strong>{statusLabel(approval.decision)}</strong><span>{approval.action}{approval.comment ? ` — ${approval.comment}` : ""}</span><time dateTime={approval.created_at}>{formatDate(approval.created_at, true)}</time></li>)}</ul> : <p className="stakeholder-empty-inline">Belum ada persetujuan tercatat.</p>}
                  {canUpdateNda && !stakeholder.archived_at && (!canViewLinkedDocs || linkedDocs.value !== null || linkedDocs.error) ? <StakeholderNdaForm
                    key={nda.id + "-" + ndas.retry + "-" + (linkedDocs.value ? "docs" : "loading")}
                    nda={nda} onSaved={retryNdas} stakeholderId={id}
                    {...(canViewLinkedDocs && linkedDocs.value && !linkedDocs.error ? { documents: linkedDocs.value } : {})}
                    usedDocumentIds={data.flatMap(item => item.document_id ? [item.document_id] : [])}
                    initiallyOpen={!!requestedNdaDocument && nda.document_id === requestedNdaDocument} /> : null}
                </article>
              ))}</div> : <EmptyState description="Belum ada catatan persetujuan NDA formal. File NDA yang telah ditautkan dari Pusat Dokumen ditampilkan pada bagian berikutnya." title="Catatan NDA formal belum tersedia" />}
            </section>
          )}
        </ResourcePanel>
      ) : null}

      {activeTab === "nda" && canViewLinkedDocs ? (
        <ResourcePanel state={linkedDocs} label="Memuat dokumen NDA yang terkait"
          retry={retryLinkedDocs}>
          {data => <StakeholderLinkedDocuments ndaOnly
            documents={data.filter(doc => doc.folder_key === "nda-pks")} />}
        </ResourcePanel>
      ) : null}

      {activeTab === "documents" && canViewLinkedDocs ? (
        <>
          {(canUploadNda || canUploadOther) && !stakeholder.archived_at ? (
            <StakeholderDocumentUpload stakeholderId={id}
              canUploadNda={canUploadNda} canUploadOther={canUploadOther}
              onUploaded={retryLinkedDocs} />
          ) : null}
          {(canLinkNda || canLinkOther) && !stakeholder.archived_at ? (
            <StakeholderDocumentPicker key={id} stakeholderId={id}
              canLinkNda={canLinkNda} canLinkOther={canLinkOther}
              onLinked={retryLinkedDocs} />
          ) : null}
          <ResourcePanel state={linkedDocs} label="Memuat dokumen stakeholder terkait"
            retry={retryLinkedDocs}>
            {data => <StakeholderLinkedDocuments documents={data} />}
          </ResourcePanel>
        </>
      ) : null}

      {activeTab === "assets" ? (
        <ResourcePanel state={assets} label="Memuat aset whitelist" retry={retryAssets}>
          {(data) => (
            <section aria-labelledby="stakeholder-assets-title" className="panel">
              <div className="panel-head"><div><h2 id="stakeholder-assets-title">Aset Whitelist</h2><p>Inventaris aset; tidak mengubah firewall atau kontrol jaringan.</p></div></div>
              {canCreateIpAsset && !stakeholder.archived_at ? (
                 <>
                   <StakeholderIpCsvUpload stakeholderId={id} onImported={retryAssets} />
                   <StakeholderIpAssetForm key={`new-${assets.retry}`} onSaved={retryAssets} stakeholderId={id} />
                 </>
               ) : null}
              {data.length ? <div className="table-wrap"><table className="data-table stakeholder-table"><thead><tr><th scope="col">Aset</th><th scope="col">Jenis</th><th scope="col">Lingkungan</th><th scope="col">Klasifikasi</th><th scope="col">Status whitelist</th><th scope="col">Terverifikasi</th><th scope="col">Berlaku hingga</th><th scope="col">Aksi</th></tr></thead><tbody>{data.map((asset) => <tr key={`${asset.id}-${assets.retry}`}><td className="td-primary">{asset.label}<small className="stakeholder-code">{asset.ip_cidr ?? asset.domain_name ?? "—"}</small>{asset.notes ? <small className="stakeholder-code">{asset.notes}</small> : null}</td><td>{asset.ip_cidr ? "IP / CIDR" : "Domain"}</td><td>{asset.environment ?? "—"}</td><td>{asset.classification ?? "—"}</td><td><span className={`status-chip stakeholder-badge stakeholder-badge-${asset.whitelist_status}`}>{statusLabel(asset.whitelist_status)}</span></td><td>{formatDate(asset.verified_at)}</td><td>{formatDate(asset.valid_until)}</td><td>{canUpdateIpAsset && !stakeholder.archived_at ? <StakeholderIpAssetForm asset={asset} onSaved={retryAssets} stakeholderId={id} /> : "—"}</td></tr>)}</tbody></table></div> : <EmptyState description="Belum ada aset whitelist yang tercatat." title="Inventaris aset kosong" />}
            </section>
          )}
        </ResourcePanel>
      ) : null}

      {activeTab === "activities" ? (
        <ResourcePanel state={activities} label="Memuat riwayat aktivitas" retry={retryActivities}>
          {(data) => data.length ? (
            <section aria-labelledby="stakeholder-activity-title" className="panel">
              <div className="panel-head"><div><h2 id="stakeholder-activity-title">Riwayat Aktivitas</h2><p>Aktivitas sintetis ditandai DEMO ONLY.</p></div></div>
              <ol className="stakeholder-timeline stakeholder-activity-timeline">{data.map((activity) => <li key={activity.id}><span className="stakeholder-timeline-dot" /><div><strong>{activity.category}</strong><p>{activity.description}{activity.is_demo ? " · DEMO ONLY" : ""}</p><time dateTime={activity.created_at}>{formatDate(activity.created_at, true)}{activity.actor_label ? ` · ${activity.actor_label}` : ""}</time></div></li>)}</ol>
            </section>
          ) : <EmptyState description="Belum ada aktivitas yang tercatat." title="Riwayat aktivitas kosong" />}
        </ResourcePanel>
      ) : null}
    </>
  );
}
