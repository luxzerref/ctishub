"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import { Icon } from "@/components/ui/icon";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingState } from "@/components/ui/loading-state";
import type {
  StakeholderIpInventoryPage,
  StakeholderIpInventoryRow,
} from "@/modules/infrastructure/stakeholder-ip-assets";
import type { WhitelistStatus } from "@/modules/stakeholders/whitelist-status";

type StatusFilter = "all" | WhitelistStatus;

const statusLabels: Record<WhitelistStatus, string> = {
  approved: "Disetujui",
  pending: "Menunggu",
  expired: "Kedaluwarsa",
  rejected: "Ditolak",
  not_requested: "Belum diajukan",
};

function date(value: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "—"
    : parsed.toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta" });
}

/** Cross-stakeholder view of the SAME records entered on stakeholder profiles. */
export function StakeholderIpInventory() {
  const [rows, setRows] = useState<StakeholderIpInventoryRow[]>([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [loading, setLoading] = useState(true);
  const [partial, setPartial] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  const load = useCallback(async (signal: AbortSignal) => {
    setLoading(true);
    setError("");
    setPartial(false);
    try {
      const collected: StakeholderIpInventoryRow[] = [];
      let cursor: string | null = null;
      // Bounded DB pagination; no Nextcloud/remote reads on this screen.
      for (let page = 0; page < 100; page++) {
        const query = new URLSearchParams({ limit: "100" });
        if (cursor) query.set("cursor", cursor);
        const response = await fetch(
          "/api/v1/infrastructure/stakeholder-ip-assets?" + query.toString(),
          { signal, cache: "no-store", credentials: "same-origin" },
        );
        if (!response.ok) {
          if (response.status === 403) {
            throw new Error("Akses Aset Stakeholder membutuhkan izin membaca infrastruktur, stakeholder, dan IP whitelist.");
          }
          throw new Error("Daftar IP whitelist belum dapat dibaca.");
        }
        const result = await response.json() as StakeholderIpInventoryPage;
        collected.push(...result.data);
        if (!result.next_cursor) {
          cursor = null;
          break;
        }
        if (result.next_cursor === cursor) throw new Error("Halaman inventaris berulang.");
        cursor = result.next_cursor;
      }
      if (!signal.aborted) {
        setRows(collected);
        setPartial(cursor !== null);
      }
    } catch (cause) {
      if (!signal.aborted) setError(cause instanceof Error ? cause.message : "Gagal membaca inventaris IP.");
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load, retry]);

  const visible = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("id-ID");
    return rows.filter(row => (status === "all" || row.whitelist_status === status) &&
      (!q || [
        row.ip_cidr, row.label, row.domain_name, row.environment,
        row.stakeholder.name, row.stakeholder.legal_name, row.stakeholder.code,
      ].some(value => value?.toLocaleLowerCase("id-ID").includes(q))))
      .sort((left, right) =>
        left.stakeholder.name.localeCompare(right.stakeholder.name, "id") ||
        left.ip_cidr.localeCompare(right.ip_cidr, "id"));
  }, [rows, search, status]);

  const counts = useMemo(() => ({
    all: rows.length,
    approved: rows.filter(row => row.whitelist_status === "approved").length,
    pending: rows.filter(row => row.whitelist_status === "pending").length,
    expired: rows.filter(row => row.whitelist_status === "expired").length,
  }), [rows]);

  return (
    <section className="panel" aria-labelledby="stakeholder-ip-inventory-title">
      <div className="panel-head">
        <div>
          <h2 id="stakeholder-ip-inventory-title">ASET STAKEHOLDER · IP WHITELIST</h2>
          <p>Gabungan IP yang dicatat di profil stakeholder, dengan status persetujuan terakhir.
            Tidak melakukan perubahan firewall atau menggandakan data.</p>
        </div>
        <button type="button" className="action-button secondary"
          disabled={loading} onClick={() => setRetry(value => value + 1)}>
          <Icon name="refresh-cw" />Muat ulang
        </button>
      </div>

      {!loading && !error ? (
        <div className="vm-summary" aria-label="Ringkasan IP whitelist">
          <article className="vm-summary-card"><span>Total IP tercatat</span><strong>{counts.all}</strong></article>
          <article className="vm-summary-card"><span>Disetujui</span><strong>{counts.approved}</strong></article>
          <article className="vm-summary-card"><span>Menunggu</span><strong>{counts.pending}</strong></article>
          <article className="vm-summary-card"><span>Kedaluwarsa</span><strong>{counts.expired}</strong></article>
        </div>
      ) : null}

      <div className="page-tools vm-inventory-tools">
        <label className="search-field vm-search-field">
          <Icon name="search" />
          <input type="search" aria-label="Cari IP atau stakeholder"
            placeholder="Cari IP/CIDR, nama stakeholder, kode, domain..."
            value={search} onChange={event => setSearch(event.target.value)} />
        </label>
        <label className="vm-filter">
          <span className="visually-hidden">Filter status whitelist</span>
          <select value={status} aria-label="Filter status whitelist"
            onChange={event => setStatus(event.target.value as StatusFilter)}>
            <option value="all">Semua status whitelist</option>
            {Object.entries(statusLabels).map(([key, label]) =>
              <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
      </div>
      {loading ? <LoadingState label="Memuat inventaris IP stakeholder" lines={5} /> : null}
      {error ? <ErrorState description={error}
        onRetry={() => setRetry(value => value + 1)} /> : null}
      {partial ? <p role="status" className="stakeholder-readonly-note">
        Sebagian besar inventaris ditampilkan. Hubungi administrator jika jumlah IP melebihi 10.000 baris.
      </p> : null}

      {!loading && !error && !visible.length ? (
        <EmptyState title="Aset IP tidak ditemukan"
          description={rows.length
            ? "Tidak ada IP yang cocok dengan pencarian atau status whitelist."
            : "Belum ada IP di inventaris stakeholder. Tambahkan IP melalui profil stakeholder."} />
      ) : null}
      {!loading && !error && visible.length ? (
        <div className="table-wrap">
          <table className="data-table stakeholder-table">
            <thead><tr>
              <th scope="col">IP / CIDR</th>
              <th scope="col">Stakeholder</th>
              <th scope="col">Nama aset / Domain</th>
              <th scope="col">Status whitelist</th>
              <th scope="col">Berlaku hingga</th>
              <th scope="col">Aksi</th>
            </tr></thead>
            <tbody>{visible.map(row => (
              <tr key={row.id}>
                <td><strong>{row.ip_cidr}</strong></td>
                <td>
                  <Link href={`/stakeholders/${encodeURIComponent(row.stakeholder.id)}?tab=assets`}>
                    <strong>{row.stakeholder.name}</strong>
                  </Link>
                  <small className="stakeholder-code">
                    {row.stakeholder.legal_name ?? row.stakeholder.code}
                  </small>
                </td>
                <td>{row.label}
                  {row.domain_name ? <small className="stakeholder-code">{row.domain_name}</small> : null}
                </td>
                <td><span className={`status-chip stakeholder-badge stakeholder-badge-${row.whitelist_status}`}>
                  {statusLabels[row.whitelist_status]}
                </span></td>
                <td>{date(row.valid_until)}</td>
                <td><Link className="action-button secondary"
                  href={`/stakeholders/${encodeURIComponent(row.stakeholder.id)}?tab=assets`}>
                  <Icon name="eye" />Lihat
                </Link></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      ) : null}
      <footer className="documents-footer">
        <span>{visible.length} IP sesuai filter · {rows.length} IP terdaftar</span>
        <span>Sumber: PostgreSQL / Profil Stakeholder · Aset Whitelist</span>
      </footer>
    </section>
  );
}
