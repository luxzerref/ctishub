"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingState } from "@/components/ui/loading-state";
import type { StakeholderProgressDto, StakeholderReadDto } from "@/modules/stakeholders/read";

const detailTabs = [
  { id: "profile", label: "Profil" },
  { id: "progress", label: "Progress" },
  { id: "nda", label: "NDA & Persuratan" },
  { id: "ip-whitelist", label: "Aset IP & Whitelist" },
  { id: "feeds", label: "Feeds" },
  { id: "csirt", label: "CSIRT" },
  { id: "activities", label: "Kegiatan" },
  { id: "history", label: "Riwayat" },
] as const;

const unavailableTabDescriptions: Record<string, string> = {
  nda: "Register NDA, persuratan, klasifikasi, dan arsip belum tersedia pada schema saat ini. Data tidak disimulasikan.",
  "ip-whitelist": "Schema aset IP dan histori permohonan/keputusan whitelist belum tersedia. Tidak ada perubahan firewall.",
  feeds: "Schema metadata feeds/laporan belum tersedia. Payload IOC tidak disimpan atau ditampilkan.",
  csirt: "Schema unit dan verifikasi CSIRT belum tersedia; status tidak diasumsikan.",
  activities: "Kegiatan dan penugasan belum tersedia dalam schema saat ini.",
  history: "Riwayat audit Stakeholder memerlukan aturan visibilitas audit khusus sebelum dapat ditampilkan.",
};

export function StakeholderDetail({ id }: { id: string }) {
  const searchParams = useSearchParams();
  const requestedTab = searchParams.get("tab");
  const activeTab = detailTabs.find(({ id: tabId }) => tabId === requestedTab)?.id ?? "profile";
  const [stakeholder, setStakeholder] = useState<StakeholderReadDto | null>(null);
  const [progress, setProgress] = useState<StakeholderProgressDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [progressLoading, setProgressLoading] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState(false);
  const [progressError, setProgressError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [progressRetry, setProgressRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(false);
    setNotFound(false);

    fetch(`/api/v1/stakeholders/${encodeURIComponent(id)}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (response.status === 404) {
          setNotFound(true);
          return null;
        }
        if (!response.ok) {
          throw new Error("Stakeholder detail request failed.");
        }
        const body = (await response.json()) as { data: StakeholderReadDto };
        return body.data;
      })
      .then((data) => {
        if (!controller.signal.aborted && data) {
          setStakeholder(data);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setError(true);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [id, retry]);

  useEffect(() => {
    if (activeTab !== "progress") {
      return;
    }

    const controller = new AbortController();
    setProgressLoading(true);
    setProgressError(false);
    fetch(`/api/v1/stakeholders/${encodeURIComponent(id)}/progress`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error("Stakeholder progress request failed.");
        }
        const body = (await response.json()) as { data: StakeholderProgressDto };
        return body.data;
      })
      .then((data) => {
        if (!controller.signal.aborted) {
          setProgress(data);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setProgressError(true);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setProgressLoading(false);
        }
      });

    return () => controller.abort();
  }, [activeTab, id, progressRetry]);

  if (loading) return <LoadingState label="Memuat profil stakeholder" lines={4} />;
  if (error) {
    return (
      <ErrorState
        description="Profil stakeholder tidak dapat dimuat. Silakan coba kembali."
        onRetry={() => setRetry((current) => current + 1)}
      />
    );
  }
  if (notFound || !stakeholder) {
    return (
      <EmptyState
        description="Data mungkin telah dihapus atau tidak tersedia."
        title="Stakeholder tidak ditemukan"
      />
    );
  }

  return (
    <>
      <p className="stakeholder-back"><Link href="/stakeholders">← Kembali ke daftar stakeholder</Link></p>
      <nav aria-label="Bagian profil stakeholder" className="stakeholder-tabs">
        {detailTabs.map((tab) => (
          <Link
            aria-current={activeTab === tab.id ? "page" : undefined}
            className={activeTab === tab.id ? "stakeholder-tab active" : "stakeholder-tab"}
            href={tab.id === "profile" ? `/stakeholders/${id}` : `/stakeholders/${id}?tab=${tab.id}`}
            key={tab.id}
          >
            {tab.label}
          </Link>
        ))}
      </nav>

      {activeTab === "profile" ? (
        <section aria-labelledby="stakeholder-detail-title" className="panel stakeholder-detail-panel">
          <div className="panel-head">
            <div>
              <h2 id="stakeholder-detail-title">{stakeholder.name}</h2>
              <p>{stakeholder.stakeholder_code}</p>
            </div>
            <span className="status-chip">{stakeholder.status}</span>
          </div>
          <dl className="stakeholder-detail-grid">
            <div><dt>Sektor</dt><dd>{stakeholder.sector?.name ?? "Belum ditetapkan"}</dd></div>
            <div><dt>Kode sektor</dt><dd>{stakeholder.sector?.code ?? "—"}</dd></div>
            <div><dt>Nama legal</dt><dd>{stakeholder.legal_name ?? "—"}</dd></div>
            <div><dt>Tipe</dt><dd>{stakeholder.stakeholder_type ?? "—"}</dd></div>
            <div><dt>Dibuat</dt><dd>{new Date(stakeholder.created_at).toLocaleDateString("id-ID")}</dd></div>
            <div><dt>Diperbarui</dt><dd>{new Date(stakeholder.updated_at).toLocaleDateString("id-ID")}</dd></div>
          </dl>
        </section>
      ) : activeTab === "progress" ? (
        progressLoading ? (
          <LoadingState label="Memuat progress workflow stakeholder" lines={3} />
        ) : progressError ? (
          <ErrorState
            description="Progress workflow tidak dapat dimuat. Silakan coba kembali."
            onRetry={() => setProgressRetry((current) => current + 1)}
          />
        ) : progress?.workflow_instances.length ? (
          <section aria-labelledby="stakeholder-progress-title" className="panel">
            <div className="panel-head">
              <div><h2 id="stakeholder-progress-title">Progress CTIS</h2>
                <p>Stage dibaca dari workflow versioned; perubahan stage menunggu SOP-001.</p></div>
            </div>
            {progress.workflow_instances.map((instance) => (
              <article className="stakeholder-workflow-card" key={instance.id}>
                <div className="panel-head">
                  <div><h3>{instance.workflow_name} <small>v{instance.workflow_version}</small></h3>
                    <p>{instance.workflow_code} · {instance.status}{instance.is_demo ? " · DEMO ONLY" : ""}</p></div>
                </div>
                <p className="stakeholder-current-stage">
                  Stage saat ini: <strong>{instance.current_stage?.label ?? "Belum dipetakan"}</strong>
                </p>
                {instance.events.length ? (
                  <ol className="stakeholder-stage-history">
                    {instance.events.map((event) => (
                      <li key={event.id}>
                        <span>{event.stage_label}</span>
                        <small>{event.action}</small>
                        <time dateTime={event.created_at}>
                          {new Intl.DateTimeFormat("id-ID", {
                            dateStyle: "medium",
                            timeStyle: "short",
                            timeZone: "Asia/Jakarta",
                          }).format(new Date(event.created_at))}
                        </time>
                      </li>
                    ))}
                  </ol>
                ) : <p className="empty-state">Belum ada event progress.</p>}
              </article>
            ))}
          </section>
        ) : (
          <EmptyState description="Progress baru ditampilkan setelah ada instance workflow yang terhubung." title="Belum ada progress" />
        )
      ) : (
        <section aria-labelledby="stakeholder-unavailable-title" className="panel">
          <div className="panel-head"><div>
            <h2 id="stakeholder-unavailable-title">{detailTabs.find(({ id: tabId }) => tabId === activeTab)?.label}</h2>
            <p>Bagian ini belum dapat menyajikan data dengan aman.</p>
          </div></div>
          <p className="stakeholder-domain-blocker">{unavailableTabDescriptions[activeTab]}</p>
        </section>
      )}
    </>
  );
}
