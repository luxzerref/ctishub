"use client";

import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { CtisTableView, type CtisTableViewMode } from "@/components/ui/ctis-table-view";
import { useCallback, useEffect, useMemo, useState } from "react";

import { useReferenceOptions } from "@/components/ui/reference-select";
import { MasterDataBadge } from "@/components/stakeholders/master-data-badge";
import { displayReferenceValue } from "@/modules/reference/catalog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingState } from "@/components/ui/loading-state";
import {
  type VmAssetDto,
  type VmAssetListResponse,
  vmStatusClass,
  vmStatusLabel,
} from "@/components/infrastructure/vm-asset-types";

const pageSize = 20;
type SortField = "name" | "ipAddress" | "operatingSystem" | "hypervisor" | "environment" | "status";

async function loadVmAssets(signal: AbortSignal, includeArchived: boolean): Promise<VmAssetDto[]> {
  const assets: VmAssetDto[] = [];
  let cursor: string | undefined;
  do {
    const query = new URLSearchParams({ limit: "100" });
    if (cursor) query.set("cursor", cursor);
    if (includeArchived) query.set("include_archived", "true");
    const response = await fetch(`/api/v1/infrastructure/vm-assets?${query}`, {
      cache: "no-store",
      signal,
    });
    if (!response.ok) {
      const error = (await response.json().catch(() => null)) as {
        error?: { code?: string };
      } | null;
      throw new Error(error?.error?.code ?? String(response.status));
    }
    const result = (await response.json()) as VmAssetListResponse;
    assets.push(...result.data);
    cursor = result.next_cursor ?? undefined;
  } while (cursor && !signal.aborted);
  return assets;
}

export function VmInventory({
  canCreate,
  canArchive,
  canRestore,
}: {
  canCreate: boolean;
  canArchive: boolean;
  canRestore: boolean;
}) {
  const [assets, setAssets] = useState<VmAssetDto[]>([]);
  const { options: osOptions } = useReferenceOptions("vm_operating_system", undefined, true);
  const { options: hypervisorOptions } = useReferenceOptions("vm_hypervisor", undefined, true);
  const { options: environmentOptions } = useReferenceOptions("vm_environment", undefined, true);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [environment, setEnvironment] = useState("");
  const [hypervisor, setHypervisor] = useState("");
  const [sort, setSort] = useState<SortField>("name");
  const [order, setOrder] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [tableView, setTableView] = useState<CtisTableViewMode>("table");
  const [includeArchived, setIncludeArchived] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [mutatingId, setMutatingId] = useState<string | null>(null);
  const [mutationMessage, setMutationMessage] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim().toLocaleLowerCase("id-ID"));
      setPage(1);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const load = useCallback(
    async (signal: AbortSignal) => {
      setLoading(true);
      setError("");
      try {
        const result = await loadVmAssets(signal, includeArchived && canRestore);
        if (!signal.aborted) setAssets(result);
      } catch (requestError) {
        if (!signal.aborted) {
          const code = requestError instanceof Error ? requestError.message : "";
          setError(
            code === "FORBIDDEN"
              ? "Akun Anda belum memiliki permission vm-assets:read untuk melihat inventaris."
              : "Inventaris VM tidak dapat dimuat. Periksa koneksi dan coba kembali.",
          );
        }
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    },
    [canRestore, includeArchived],
  );

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load, retry]);

  const activeAssets = useMemo(() => assets.filter(({ archivedAt }) => !archivedAt), [assets]);
  const statistics = useMemo(
    () => ({
      total: activeAssets.length,
      running: activeAssets.filter(({ status }) => vmStatusClass(status) === "running").length,
      maintenance: activeAssets.filter(({ status }) => status.toLowerCase() === "maintenance")
        .length,
      stopped: activeAssets.filter(({ status }) => status.toLowerCase() === "stopped").length,
    }),
    [activeAssets],
  );
  const environments = useMemo(
    () =>
      [
        ...new Set(
          assets
            .map(({ environment }) => environment)
            .filter((item): item is string => Boolean(item)),
        ),
      ].sort(),
    [assets],
  );
  const hypervisors = useMemo(
    () =>
      [
        ...new Set(
          assets
            .map(({ hypervisor }) => hypervisor)
            .filter((item): item is string => Boolean(item)),
        ),
      ].sort(),
    [assets],
  );
  const filtered = useMemo(() => {
    const searchFields: Array<keyof VmAssetDto> = [
      "name",
      "hostname",
      "ipAddress",
      "operatingSystem",
      "hypervisor",
    ];
    return assets
      .filter((asset) => (includeArchived ? true : !asset.archivedAt))
      .filter((asset) => !status || asset.status.toLowerCase() === status)
      .filter((asset) => !environment || asset.environment === environment)
      .filter((asset) => !hypervisor || asset.hypervisor === hypervisor)
      .filter(
        (asset) =>
          !search ||
          searchFields.some((field) =>
            String(asset[field] ?? "")
              .toLocaleLowerCase("id-ID")
              .includes(search),
          ),
      )
      .sort((a, b) => {
        const left = String(a[sort] ?? "").toLocaleLowerCase("id-ID");
        const right = String(b[sort] ?? "").toLocaleLowerCase("id-ID");
        return (
          (left.localeCompare(right, "id-ID", { numeric: true }) || a.id.localeCompare(b.id)) *
          (order === "asc" ? 1 : -1)
        );
      });
  }, [assets, environment, hypervisor, includeArchived, order, search, sort, status]);
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pageRows = filtered.slice((page - 1) * pageSize, page * pageSize);
  const hasFilters = Boolean(searchInput || status || environment || hypervisor || includeArchived);

  function setSortField(field: SortField) {
    if (sort === field) setOrder((current) => (current === "asc" ? "desc" : "asc"));
    else {
      setSort(field);
      setOrder("asc");
    }
    setPage(1);
  }

  function resetFilters() {
    setSearchInput("");
    setSearch("");
    setStatus("");
    setEnvironment("");
    setHypervisor("");
    setIncludeArchived(false);
    setPage(1);
  }

  async function setArchived(asset: VmAssetDto, archived: boolean) {
    if (
      !window.confirm(
        archived ? "Arsipkan VM ini? Data tidak akan dihapus." : "Pulihkan VM ini dari arsip?",
      )
    ) {
      return;
    }
    setMutatingId(asset.id);
    setMutationMessage("");
    try {
      const response = await fetch(
        `/api/v1/infrastructure/vm-assets/${encodeURIComponent(asset.id)}/${archived ? "archive" : "restore"}`,
        { method: "POST" },
      );
      if (!response.ok) {
        setMutationMessage(
          response.status === 403
            ? "Akun Anda belum memiliki permission untuk aksi arsip VM."
            : "Status arsip VM belum berhasil diubah.",
        );
        return;
      }
      setRetry((current) => current + 1);
    } catch {
      setMutationMessage("Layanan tidak dapat dijangkau. Coba kembali.");
    } finally {
      setMutatingId(null);
    }
  }

  return (
    <>
      {canCreate ? (
        <div className="vm-inventory-actions">
          <Link className="action-button" href="/infrastructure/new">
            + Tambah VM
          </Link>
        </div>
      ) : null}

      {!loading && !error ? (
        <section aria-label="Statistik inventaris VM" className="vm-summary">
          <article className="vm-summary-card">
            <span>Total VM</span>
            <strong>{statistics.total}</strong>
          </article>
          <article className="vm-summary-card vm-summary-running">
            <span>Running / Aktif</span>
            <strong>{statistics.running}</strong>
          </article>
          <article className="vm-summary-card vm-summary-maintenance">
            <span>Maintenance</span>
            <strong>{statistics.maintenance}</strong>
          </article>
          <article className="vm-summary-card vm-summary-stopped">
            <span>Stopped</span>
            <strong>{statistics.stopped}</strong>
          </article>
        </section>
      ) : null}

      <section aria-label="Filter inventaris VM" className="page-tools vm-inventory-tools">
        <label className="search-field vm-search-field">
          <span className="visually-hidden">Cari nama, hostname, IP, OS, atau hypervisor</span>
          <input
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Cari nama, IP, OS, hypervisor"
            type="search"
            value={searchInput}
          />
        </label>
        <label className="vm-filter">
          <span className="visually-hidden">Filter status</span>
          <select
            className="pill-select"
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
            value={status}
          >
            <option value="">Semua status</option>
            {["running", "maintenance", "stopped", "active"].map((item) => (
              <option key={item} value={item}>
                {vmStatusLabel(item)}
              </option>
            ))}
            {[...new Set(assets.map(({ status: item }) => item.toLowerCase()))]
              .filter((item) => !["running", "maintenance", "stopped", "active"].includes(item))
              .sort()
              .map((item) => (
                <option key={item} value={item}>
                  {vmStatusLabel(item)}
                </option>
              ))}
          </select>
        </label>
        <label className="vm-filter">
          <span className="visually-hidden">Filter environment</span>
          <select
            className="pill-select"
            onChange={(event) => {
              setEnvironment(event.target.value);
              setPage(1);
            }}
            value={environment}
          >
            <option value="">Semua environment</option>
            {environments.map((item) => (
              <option key={item} value={item}>
                {displayReferenceValue(item, environmentOptions)}
              </option>
            ))}
          </select>
        </label>
        <label className="vm-filter">
          <span className="visually-hidden">Filter hypervisor</span>
          <select
            className="pill-select"
            onChange={(event) => {
              setHypervisor(event.target.value);
              setPage(1);
            }}
            value={hypervisor}
          >
            <option value="">Semua hypervisor</option>
            {hypervisors.map((item) => (
              <option key={item} value={item}>
                {displayReferenceValue(item, hypervisorOptions)}
              </option>
            ))}
          </select>
        </label>
        {canRestore ? (
          <label className="vm-archived-filter">
            <input
              checked={includeArchived}
              onChange={(event) => {
                setIncludeArchived(event.target.checked);
                setPage(1);
              }}
              type="checkbox"
            />
            <span>Tampilkan arsip</span>
          </label>
        ) : null}
        {hasFilters ? (
          <button className="action-button secondary" onClick={resetFilters} type="button">
            Reset filter
          </button>
        ) : null}
      </section>

      {mutationMessage ? (
        <p className="form-error" role="alert">
          {mutationMessage}
        </p>
      ) : null}
      {loading ? <LoadingState label="Memuat inventaris VM" lines={5} /> : null}
      {error ? (
        <ErrorState description={error} onRetry={() => setRetry((current) => current + 1)} />
      ) : null}
      {!loading && !error && filtered.length === 0 ? (
        <EmptyState
          description={
            hasFilters
              ? "Tidak ada VM yang cocok dengan pencarian atau filter."
              : "Belum ada VM dalam inventaris."
          }
          title="VM tidak ditemukan"
        />
      ) : null}

      {!loading && !error && pageRows.length > 0 ? (
        <section aria-labelledby="vm-table-title" className="panel vm-inventory-panel">
          <div className="panel-head">
            <div className="stakeholder-table-heading">
              <span aria-hidden="true" className="stakeholder-table-heading-icon"><Icon name="monitor" /></span>
              <div><h2 id="vm-table-title">Daftar Virtual Machine</h2><p>{filtered.length} data sesuai filter</p></div>
            </div>
          </div>
          <CtisTableView className="table-wrap ctis-mobile-table-wrap" view={tableView} onViewChange={setTableView}
            cardControls={<div className="ctis-table-view-sort" role="group" aria-label="Urutkan data">
              <button type="button" aria-pressed={sort === "name"} onClick={() => setSortField("name")}>Nama</button>
              <button type="button" aria-pressed={sort === "status"} onClick={() => setSortField("status")}>Status</button>
            </div>}>
            <table className="data-table vm-table ctis-operational-table ctis-mobile-card-table">
              <thead>
                <tr>
                  <th scope="col">No.</th>
                  <th
                    aria-sort={
                      sort === "name" ? (order === "asc" ? "ascending" : "descending") : "none"
                    }
                    scope="col"
                  >
                    <button
                      className="table-sort"
                      onClick={() => setSortField("name")}
                      type="button"
                    >
                      Nama VM / Hostname
                    </button>
                  </th>
                  <th
                    aria-sort={
                      sort === "ipAddress" ? (order === "asc" ? "ascending" : "descending") : "none"
                    }
                    scope="col"
                  >
                    <button
                      className="table-sort"
                      onClick={() => setSortField("ipAddress")}
                      type="button"
                    >
                      IP Address
                    </button>
                  </th>
                  <th
                    aria-sort={
                      sort === "operatingSystem"
                        ? order === "asc"
                          ? "ascending"
                          : "descending"
                        : "none"
                    }
                    scope="col"
                  >
                    <button
                      className="table-sort"
                      onClick={() => setSortField("operatingSystem")}
                      type="button"
                    >
                      OS
                    </button>
                  </th>
                  <th
                    aria-sort={
                      sort === "hypervisor"
                        ? order === "asc"
                          ? "ascending"
                          : "descending"
                        : "none"
                    }
                    scope="col"
                  >
                    <button
                      className="table-sort"
                      onClick={() => setSortField("hypervisor")}
                      type="button"
                    >
                      Hypervisor
                    </button>
                  </th>
                  <th
                    aria-sort={
                      sort === "environment"
                        ? order === "asc"
                          ? "ascending"
                          : "descending"
                        : "none"
                    }
                    scope="col"
                  >
                    <button
                      className="table-sort"
                      onClick={() => setSortField("environment")}
                      type="button"
                    >
                      Environment
                    </button>
                  </th>
                  <th scope="col">Spesifikasi</th>
                  <th
                    aria-sort={
                      sort === "status" ? (order === "asc" ? "ascending" : "descending") : "none"
                    }
                    scope="col"
                  >
                    <button
                      className="table-sort"
                      onClick={() => setSortField("status")}
                      type="button"
                    >
                      Status
                    </button>
                  </th>
                  <th scope="col">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((asset, index) => (
                  <tr key={asset.id}>
                    <td className="text-muted" data-label="No.">{(page - 1) * pageSize + index + 1}</td>
                    <td className="td-primary" data-label="Nama VM / Hostname">
                      <Link href={`/infrastructure/${encodeURIComponent(asset.id)}`}>
                        {asset.name}
                      </Link>
                      <small>{asset.hostname ?? "—"}</small>
                    </td>
                    <td data-label="IP Address">{asset.ipAddress ?? "—"}</td>
                    <td data-label="OS"><MasterDataBadge label={displayReferenceValue(asset.operatingSystem, osOptions)} tone={osOptions.find(row => row.code === asset.operatingSystem)?.badgeTone} /></td>
                    <td data-label="Hypervisor"><MasterDataBadge label={displayReferenceValue(asset.hypervisor, hypervisorOptions)} tone={hypervisorOptions.find(row => row.code === asset.hypervisor)?.badgeTone} /></td>
                    <td data-label="Environment"><MasterDataBadge label={displayReferenceValue(asset.environment, environmentOptions)} tone={environmentOptions.find(row => row.code === asset.environment)?.badgeTone} /></td>
                    <td data-label="Spesifikasi"><div>
                      {asset.vCPU ? `${asset.vCPU} vCPU` : "—"}
                      <small>{asset.ramGB ? `${asset.ramGB} GB RAM` : "RAM —"}</small>
                      <small>
                        {asset.storageGB ? `${asset.storageGB} GB storage` : "Storage —"}
                      </small>
                    </div></td>
                    <td data-label="Status">
                      <span
                        className={`status-chip vm-status-${vmStatusClass(asset.archivedAt ? "archived" : asset.status)}`}
                      >
                        {asset.archivedAt ? "Arsip" : vmStatusLabel(asset.status)}
                      </span>
                    </td>
                    <td data-label="Aksi">
                      <div className="stakeholder-row-actions">
                        {!asset.archivedAt ? <Link aria-label={`Lihat VM ${asset.name}`} title="Lihat VM" className="stakeholder-action-icon stakeholder-action-view" href={`/infrastructure/${encodeURIComponent(asset.id)}`}><Icon name="eye" /></Link> : null}
                        {asset.archivedAt ? (canRestore ? (
                          <button aria-label={`Pulihkan ${asset.name}`} title="Pulihkan" className="stakeholder-action-icon ctis-row-restore" disabled={mutatingId === asset.id} onClick={() => void setArchived(asset, false)} type="button"><Icon name="refresh-cw" /></button>
                        ) : null) : canArchive ? (
                          <button aria-label={`Arsipkan ${asset.name} (bukan hapus permanen)`} title="Arsipkan (bukan hapus permanen)" className="stakeholder-action-icon stakeholder-action-archive" disabled={mutatingId === asset.id} onClick={() => void setArchived(asset, true)} type="button"><Icon name="trash" /></button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CtisTableView>
          <nav aria-label="Halaman daftar VM" className="stakeholder-pagination">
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
