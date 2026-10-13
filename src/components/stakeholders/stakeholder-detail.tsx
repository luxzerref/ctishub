"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingState } from "@/components/ui/loading-state";
import type { StakeholderReadDto } from "@/modules/stakeholders/read";

export function StakeholderDetail({ id }: { id: string }) {
  const [stakeholder, setStakeholder] = useState<StakeholderReadDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);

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
    </>
  );
}
