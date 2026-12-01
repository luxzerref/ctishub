"use client";

import { useReferenceOptions } from "@/components/ui/reference-select";
import { MasterDataBadge } from "@/components/stakeholders/master-data-badge";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { ActivityForm } from "@/components/activities/activity-form";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingState } from "@/components/ui/loading-state";
import {
  activityMethodLabels,
  activityStatusLabels,
  activityTypeLabels,
  type ActivityStatus,
  type ActivityType,
} from "@/modules/activities/contract";
import type { ActivityDto } from "@/modules/activities/read";
import { formatJakartaDateTime } from "@/modules/activities/time";

export function ActivityDetail({
  id,
  canUpdate = false,
  canArchive = false,
  canRestore = false,
  canReadStakeholders = false,
  initialEditing = false,
  initialSaved = false,
}: {
  id: string;
  canUpdate?: boolean;
  canArchive?: boolean;
  canRestore?: boolean;
  canReadStakeholders?: boolean;
  initialEditing?: boolean;
  initialSaved?: boolean;
}) {
  const [activity, setActivity] = useState<ActivityDto | null>(null);
  const { options: activityTypeChoices } = useReferenceOptions("activity_type", undefined, true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [editing, setEditing] = useState(initialEditing && canUpdate);
  const [saveSuccess, setSaveSuccess] = useState(initialSaved);
  const [mutating, setMutating] = useState(false);
  const [mutationError, setMutationError] = useState("");
  const [mutationSuccess, setMutationSuccess] = useState("");

  useEffect(() => {
    setSaveSuccess(initialSaved);
  }, [initialSaved]);

  const load = useCallback(async (signal: AbortSignal) => {
    setLoading(true);
    setError(false);
    try {
      const response = await fetch(`/api/v1/activities/${encodeURIComponent(id)}`, {
        cache: "no-store",
        signal,
      });
      if (!response.ok) throw new Error("Activity detail request failed.");
      const result = (await response.json()) as { data: ActivityDto };
      if (!signal.aborted) setActivity(result.data);
    } catch {
      if (!signal.aborted) setError(true);
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load, retry]);

  async function mutate(action: "cancel" | "archive" | "restore") {
    if (!activity) return;
    const confirmation = {
      cancel: "Batalkan kegiatan ini? Statusnya akan berubah menjadi Dibatalkan.",
      archive: "Arsipkan kegiatan ini? Data tidak akan dihapus.",
      restore: "Pulihkan kegiatan ini dari arsip?",
    }[action];
    if (!window.confirm(confirmation)) return;
    setMutating(true);
    setMutationError("");
    setMutationSuccess("");
    try {
      const response = await fetch(
        action === "restore"
          ? `/api/v1/activities/${encodeURIComponent(id)}/restore`
          : `/api/v1/activities/${encodeURIComponent(id)}`,
        action === "cancel"
          ? {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ status: "CANCELLED" }),
            }
          : { method: action === "archive" ? "DELETE" : "POST" },
      );
      if (!response.ok) {
        setMutationError(response.status === 403
          ? "Akun Anda belum memiliki permission untuk aksi ini."
          : "Status kegiatan belum berhasil diubah.");
        return;
      }
      setMutationSuccess(action === "cancel" ? "Kegiatan berhasil dibatalkan." : action === "archive" ? "Kegiatan berhasil diarsipkan." : "Kegiatan berhasil dipulihkan.");
      setRetry((current) => current + 1);
    } catch {
      setMutationError("Layanan tidak dapat dijangkau. Coba kembali.");
    } finally {
      setMutating(false);
    }
  }

  if (loading) return <LoadingState label="Memuat detail kegiatan" lines={5} />;
  if (error || !activity) {
    return (
      <ErrorState
        description="Detail kegiatan tidak dapat dimuat. Pastikan data tersedia dan Anda memiliki permission."
        onRetry={() => setRetry((current) => current + 1)}
      />
    );
  }

  return (
    <>
      <p className="stakeholder-back"><Link href="/activities">← Kembali ke daftar kegiatan</Link></p>
      {editing ? (
        <ActivityForm
          activity={activity}
          canReadStakeholders={canReadStakeholders}
          onCancel={() => {
            setEditing(false);
            setSaveSuccess(false);
          }}
          onSaved={() => {
            setEditing(false);
            setSaveSuccess(false);
            setRetry((current) => current + 1);
          }}
        />
      ) : (
        <>
          {activity.archived_at ? <p className="stakeholder-archive-notice">Kegiatan ini berada di arsip dan tidak muncul pada agenda aktif.</p> : null}
          {mutationError ? <p className="form-error" role="alert">{mutationError}</p> : null}
          {saveSuccess ? <p className="activity-success" role="status">Kegiatan berhasil disimpan.</p> : null}
          {mutationSuccess ? <p className="activity-success" role="status">{mutationSuccess}</p> : null}
          <section aria-labelledby="activity-detail-title" className="panel activity-detail-panel">
            <div className="panel-head activity-detail-heading">
              <div>
                <div className="crumb">CTIS / KEGIATAN</div>
                <h2 id="activity-detail-title">{activity.title}</h2>
                <p><MasterDataBadge label={activityTypeChoices.find((choice) => choice.code === activity.activity_type)?.label ?? activityTypeLabels[activity.activity_type as ActivityType] ?? activity.activity_type} tone={activityTypeChoices.find(choice => choice.code === activity.activity_type)?.badgeTone} /></p>
              </div>
              <div className="activity-detail-heading-actions">
                <span className={`status-chip activity-status activity-status-${activity.status.toLowerCase()}`}>
                  {activityStatusLabels[activity.status as ActivityStatus] ?? activity.status}
                </span>
                {!activity.archived_at && canUpdate ? (
                  <>
                    <button className="action-button secondary" onClick={() => { setSaveSuccess(false); setEditing(true); }} type="button">Edit</button>
                    {activity.status !== "CANCELLED" ? (
                      <button className="action-button secondary" disabled={mutating} onClick={() => void mutate("cancel")} type="button">Batalkan</button>
                    ) : null}
                  </>
                ) : null}
                {!activity.archived_at && canArchive ? (
                  <button className="action-button danger" disabled={mutating} onClick={() => void mutate("archive")} type="button">Arsip</button>
                ) : null}
                {activity.archived_at && canRestore ? (
                  <button className="action-button" disabled={mutating} onClick={() => void mutate("restore")} type="button">Pulihkan</button>
                ) : null}
              </div>
            </div>
            <dl className="stakeholder-detail-grid activity-detail-grid">
              <div><dt>Mulai</dt><dd><time dateTime={activity.starts_at}>{formatJakartaDateTime(activity.starts_at)}</time></dd></div>
              <div><dt>Selesai</dt><dd>{activity.ends_at ? <time dateTime={activity.ends_at}>{formatJakartaDateTime(activity.ends_at)}</time> : "Belum ditentukan"}</dd></div>
              <div><dt>PIC</dt><dd>{activity.pic_name ?? "Belum ditentukan"}</dd></div>
              <div><dt>Metode</dt><dd>{activity.method ? (activityMethodLabels[activity.method as keyof typeof activityMethodLabels] ?? activity.method) : "Belum ditentukan"}</dd></div>
              <div><dt>Lokasi</dt><dd>{activity.location ?? "—"}</dd></div>
              <div><dt>Link meeting</dt><dd>{activity.meeting_url ? <a href={activity.meeting_url} rel="noreferrer" target="_blank">{activity.meeting_url}</a> : "—"}</dd></div>
              <div><dt>Dibuat</dt><dd><time dateTime={activity.created_at}>{formatJakartaDateTime(activity.created_at)}</time></dd></div>
              <div><dt>Diperbarui</dt><dd><time dateTime={activity.updated_at}>{formatJakartaDateTime(activity.updated_at)}</time></dd></div>
            </dl>
          </section>
          <div className="activity-detail-sections">
            <section aria-labelledby="activity-description-title" className="panel activity-detail-section">
              <div className="panel-head"><div><h2 id="activity-description-title">Deskripsi / Agenda</h2></div></div>
              <p className="activity-detail-copy">{activity.description || "Belum ada deskripsi atau agenda."}</p>
            </section>
            <section aria-labelledby="activity-stakeholders-title" className="panel activity-detail-section">
              <div className="panel-head"><div><h2 id="activity-stakeholders-title">Stakeholder Terkait</h2></div></div>
              {!canReadStakeholders ? (
                <p className="activity-detail-copy text-muted">Data stakeholder memerlukan permission stakeholders:read.</p>
              ) : activity.stakeholders.length > 0 ? (
                <ul className="activity-stakeholder-list">
                  {activity.stakeholders.map((stakeholder) => (
                    <li key={stakeholder.id}>
                      <Link href={`/stakeholders/${encodeURIComponent(stakeholder.id)}`}>{stakeholder.name}</Link>
                      <span>{stakeholder.code}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="activity-detail-copy">Internal — tidak terkait dengan stakeholder.</p>}
            </section>
            <section aria-labelledby="activity-results-title" className="panel activity-detail-section">
              <div className="panel-head"><div><h2 id="activity-results-title">Catatan / Hasil</h2></div></div>
              <p className="activity-detail-copy">{activity.result_notes || "Belum ada catatan hasil."}</p>
            </section>
          </div>
        </>
      )}
    </>
  );
}
