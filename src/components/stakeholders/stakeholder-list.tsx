"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingState } from "@/components/ui/loading-state";
import type { StakeholderListResult, StakeholderSortField } from "@/modules/stakeholders/read";

type SectorOption = { id: string; code: string; name: string };
type SectorResponse = { data: SectorOption[] };

const pageSize = 20;

export function StakeholderList() {
  const [result, setResult] = useState<StakeholderListResult | null>(null);
  const [sectors, setSectors] = useState<SectorOption[]>([]);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [sectorId, setSectorId] = useState("");
  const [sort, setSort] = useState<StakeholderSortField>("name");
  const [order, setOrder] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const load = useCallback(async (signal: AbortSignal) => {
    setLoading(true);
    setError(false);
    try {
      const query = new URLSearchParams({
        page: String(page),
        page_size: String(pageSize),
        sort,
        order,
      });
      if (search) query.set("search", search);
      if (sectorId) query.set("sector_id", sectorId);

      const [stakeholderResponse, sectorResponse] = await Promise.all([
        fetch(`/api/v1/stakeholders?${query.toString()}`, { signal, cache: "no-store" }),
        fetch("/api/v1/stakeholders/sectors", { signal, cache: "no-store" }),
      ]);
      if (!stakeholderResponse.ok || !sectorResponse.ok) {
        throw new Error("Stakeholder data request failed.");
      }
      const [stakeholders, sectorData] = await Promise.all([
        stakeholderResponse.json() as Promise<StakeholderListResult>,
        sectorResponse.json() as Promise<SectorResponse>,
      ]);
      if (!signal.aborted) {
        setResult(stakeholders);
        setSectors(sectorData.data);
      }
    } catch {
      if (!signal.aborted) {
        setError(true);
      }
    } finally {
      if (!signal.aborted) {
        setLoading(false);
      }
    }
  }, [order, page, search, sectorId, sort]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load, retry]);

  const totalPages = result ? Math.max(1, Math.ceil(result.meta.total / pageSize)) : 1;
  const setSortField = (field: StakeholderSortField) => {
    if (sort === field) {
      setOrder((current) => (current === "asc" ? "desc" : "asc"));
    } else {
      setSort(field);
      setOrder("asc");
    }
    setPage(1);
  };

  return (
    <>
      <section aria-label="Filter daftar stakeholder" className="page-tools stakeholder-tools">
        <label className="search-field">
          <span className="visually-hidden">Cari nama atau kode stakeholder</span>
          <input
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Cari nama atau kode stakeholder"
            type="search"
            value={searchInput}
          />
        </label>
        <label className="stakeholder-sector-filter">
          <span className="visually-hidden">Filter sektor</span>
          <select
            className="pill-select"
            onChange={(event) => {
              setSectorId(event.target.value);
              setPage(1);
            }}
            value={sectorId}
          >
            <option value="">Semua sektor</option>
            {sectors.map((sector) => (
              <option key={sector.id} value={sector.id}>
                {sector.name}
              </option>
            ))}
          </select>
        </label>
        {(searchInput || sectorId) && (
          <button
            className="action-button secondary"
            onClick={() => {
              setSearchInput("");
              setSearch("");
              setSectorId("");
              setPage(1);
            }}
            type="button"
          >
            Reset filter
          </button>
        )}
      </section>

      {loading ? <LoadingState label="Memuat daftar stakeholder" lines={5} /> : null}
      {error ? (
        <ErrorState
          description="Daftar stakeholder tidak dapat dimuat. Silakan coba kembali."
          onRetry={() => setRetry((current) => current + 1)}
        />
      ) : null}
      {!loading && !error && result?.data.length === 0 ? (
        <EmptyState
          description={
            search || sectorId
              ? "Tidak ada stakeholder yang cocok dengan pencarian atau filter."
              : "Belum ada data stakeholder yang tersedia."
          }
          title="Stakeholder tidak ditemukan"
        />
      ) : null}

      {!loading && !error && result && result.data.length > 0 ? (
        <section aria-labelledby="stakeholder-table-title" className="panel stakeholder-panel">
          <div className="panel-head">
            <div>
              <h2 id="stakeholder-table-title">DAFTAR STAKEHOLDER</h2>
              <p>{result.meta.total} data sesuai filter</p>
            </div>
          </div>
          <div className="table-wrap">
            <table className="data-table stakeholder-table">
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th aria-sort={sort === "name" ? (order === "asc" ? "ascending" : "descending") : "none"} scope="col">
                    <button className="table-sort" onClick={() => setSortField("name")} type="button">
                      Stakeholder
                    </button>
                  </th>
                  <th
                    aria-sort={sort === "code" ? (order === "asc" ? "ascending" : "descending") : "none"}
                    scope="col"
                  >
                    <button className="table-sort" onClick={() => setSortField("code")} type="button">
                      Kode
                    </button>
                  </th>
                  <th scope="col">Sektor</th>
                  <th scope="col">Tipe</th>
                  <th aria-sort={sort === "status" ? (order === "asc" ? "ascending" : "descending") : "none"} scope="col">
                    <button className="table-sort" onClick={() => setSortField("status")} type="button">
                      Status
                    </button>
                  </th>
                  <th
                    aria-sort={sort === "updated_at" ? (order === "asc" ? "ascending" : "descending") : "none"}
                    scope="col"
                  >
                    <button className="table-sort" onClick={() => setSortField("updated_at")} type="button">
                      Diperbarui
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody>
                {result.data.map((stakeholder, index) => (
                  <tr key={stakeholder.id}>
                    <td className="text-muted">{(page - 1) * pageSize + index + 1}</td>
                    <td className="td-primary">
                      <Link href={`/stakeholders/${encodeURIComponent(stakeholder.id)}`}>{stakeholder.name}</Link>
                    </td>
                    <td>{stakeholder.stakeholder_code}</td>
                    <td>{stakeholder.sector?.name ?? <span className="text-muted">Belum ditetapkan</span>}</td>
                    <td>{stakeholder.stakeholder_type ?? <span className="text-muted">—</span>}</td>
                    <td><span className="status-chip">{stakeholder.status}</span></td>
                    <td>{new Date(stakeholder.updated_at).toLocaleDateString("id-ID")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <nav aria-label="Halaman daftar stakeholder" className="stakeholder-pagination">
            <span>
              Halaman {page} dari {totalPages}
            </span>
            <div>
              <button
                className="tiny-button"
                disabled={page <= 1}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                type="button"
              >
                Sebelumnya
              </button>
              <button
                className="tiny-button"
                disabled={page >= totalPages}
                onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                type="button"
              >
                Berikutnya
              </button>
            </div>
          </nav>
        </section>
      ) : null}
    </>
  );
}
