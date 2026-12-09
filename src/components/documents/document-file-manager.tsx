"use client";

import { CtisTableView, type CtisTableViewMode } from "@/components/ui/ctis-table-view";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

import { Icon } from "@/components/ui/icon";
import { CtisNavLink, CtisButton } from "@/components/ui/ctis-actions";
import { CtisNotice } from "@/components/ui/ctis-notice";
import { DocumentUploader, type DocumentUploadScopes } from "@/components/documents/document-uploader";
import { documentDetailHref } from "@/modules/documents/detail-links";
import { documentGroups, resolveDocumentFolder, type DocumentFile } from "@/modules/documents/catalog";
import type { DocumentManagedFile } from "@/modules/documents/registry-types";

type ListedFile = DocumentFile & Partial<Pick<DocumentManagedFile, "registry_status" | "registry">>;
type DocumentIndexInfo = {
  status: "never" | "ok" | "error";
  last_synced_at: string | null;
  last_error_code: string | null;
};
type Listing = {
  data?: {
    files: ListedFile[];
    metadata_enabled?: boolean;
    source?: "postgresql_index" | "nextcloud_live";
    index?: DocumentIndexInfo;
  };
  error?: { message: string };
};
export type DocumentRegistryScopes = {
  enabled: boolean;
  canManage: boolean;
  relinkEnabled: boolean;
  indexEnabled?: boolean;
};

function formatSize(size: number | null): string {
  if (size === null) return "—";
  if (size < 1024) return size + " B";
  return size < 1024 ** 2 ? (size / 1024).toFixed(1) + " KB" :
    (size / 1024 ** 2).toFixed(1) + " MB";
}
function formatDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "—" : date.toLocaleDateString("id-ID");
}
function status(status?: string, links = 0): string {
  switch (status) {
    case "linked": return "Terkait · " + links + " relasi";
    case "unlinked": return "Belum Dikaitkan";
    case "archiving": return "Sedang Diarsipkan";
    case "changed": return "Perlu Peninjauan";
    case "missing": return "File Tidak Ditemukan";
    case "unverified": return "Belum Diverifikasi";
    default: return "Belum Diregistrasi";
  }
}

/** The list has ONE action: Lihat. Preview, metadata, download and archive
 * are managed in the dedicated document profile, never crowded in a row. */
export function DocumentFileManager({
  uploadScopes, canSync = false,
}: {
  uploadScopes: DocumentUploadScopes;
  canSync?: boolean;
}) {
  const searchParams = useSearchParams();
  const requestedFolder = searchParams.get("folder") ?? "nda-pks";
  const [tableView, setTableView] = useState<CtisTableViewMode>("table");
  const [selected, setSelected] = useState(resolveDocumentFolder(requestedFolder)?.key ?? "nda-pks");
  const [files, setFiles] = useState<ListedFile[]>([]);
  const [metadataEnabled, setMetadataEnabled] = useState(false);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<"name" | "recent">("name");
  const [connected, setConnected] = useState(false);
  const [indexInfo, setIndexInfo] = useState<DocumentIndexInfo | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState("");
  const [syncFeedback, setSyncFeedback] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const folder = resolveDocumentFolder(selected);
  const canUpload = uploadScopes.enabled && !!folder &&
    (folder.key === "nda-pks" ? uploadScopes.nda :
      folder.group === "stakeholder" ? uploadScopes.stakeholder : uploadScopes.internal);

  const load = useCallback(async (signal: AbortSignal) => {
    setLoading(true);
    setError("");
    setConnected(false);
    try {
      const response = await fetch("/api/v1/documents/nextcloud?folder=" + encodeURIComponent(selected), {
        signal, cache: "no-store", credentials: "same-origin",
      });
      const json = await response.json() as Listing;
      if (!response.ok) throw new Error(json.error?.message ?? "Daftar file tidak dapat dibaca.");
      if (!signal.aborted) {
        setFiles(json.data?.files ?? []);
        setMetadataEnabled(json.data?.metadata_enabled === true);
        setIndexInfo(json.data?.source === "postgresql_index" ? json.data.index ?? null : null);
        setConnected(true);
      }
    } catch (cause) {
      if (!signal.aborted) {
        setFiles([]);
        setIndexInfo(null);
        setError(cause instanceof Error ? cause.message : "Daftar dokumen gagal dimuat.");
      }
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, [selected]);
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load, refresh]);

  async function syncFolder() {
    if (!canSync || syncing) return;
    setSyncing(true);
    setSyncError("");
    setSyncFeedback("");
    try {
      const response = await fetch(
        "/api/v1/documents/nextcloud/sync?folder=" + encodeURIComponent(selected),
        {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        },
      );
      const json = await response.json() as {
        data?: { count: number; skipped: boolean; renamed?: number };
        error?: { message?: string };
      };
      if (!response.ok || !json.data) {
        throw new Error(json.error?.message ?? "Sinkronisasi tidak berhasil.");
      }
      setSyncFeedback(json.data.skipped
        ? "Ada sinkronisasi yang lebih baru; data indeks tetap tersedia."
        : json.data.count + " file/folder berhasil diperbarui pada indeks." +
          (json.data.renamed ? " " + json.data.renamed + " nama file diselaraskan; relasi tetap utuh." : ""));
      setRefresh(value => value + 1);
    } catch (caught) {
      setSyncError(caught instanceof Error ? caught.message : "Sinkronisasi gagal.");
      setRefresh(value => value + 1);
    } finally {
      setSyncing(false);
    }
  }

  const visible = useMemo(() => files.filter(file => file.name.toLocaleLowerCase("id")
    .includes(search.trim().toLocaleLowerCase("id"))).sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "folder" ? -1 : 1;
    return sort === "recent" ? (b.modifiedAt ?? "").localeCompare(a.modifiedAt ?? "")
      : a.name.localeCompare(b.name, "id");
  }), [files, search, sort]);

  return (
    <section className="panel documents-panel" aria-labelledby="document-manager-heading">
      <div className="panel-head"><div>
        <h2 id="document-manager-heading">FILE MANAGER</h2>
        <p>Nextcloud / [ JUSTCTIS-HUB ] · 12 kategori dokumen</p>
      </div>
        <span className={"documents-connection " + (connected ? "online" : "")}>
          {connected ? (indexInfo ? "INDEKS DATABASE" : "NEXTCLOUD TERHUBUNG")
            : loading ? "MEMUAT..." : "DAFTAR TIDAK TERSEDIA"}
        </span>
      </div>
      <div className="documents-layout">
        <label className="documents-mobile-folder-select">
          <span>Pilih folder dokumen</span>
          <select aria-label="Pilih folder dokumen" value={selected}
            onChange={(event) => { setSelected(event.target.value); setSearch(""); }}>
            {documentGroups.map((group) => (
              <optgroup key={group.key} label={group.label}>
                {group.folders.map((item) => (
                  <option key={item.key} value={item.key}>{item.label}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <nav className="documents-tree" aria-label="Jenis dokumen">
          <div className="documents-tree-title">FOLDER DOKUMEN</div>
          {documentGroups.map(group => (
            <div className="documents-group" key={group.key}>
              <div className="documents-group-label"><Icon name="layers" />{group.label}</div>
              {group.folders.map(item => (
                <button type="button" key={item.key}
                  aria-current={selected === item.key ? "page" : undefined}
                  className={"documents-folder" + (selected === item.key ? " active" : "")}
                  onClick={() => { setSelected(item.key); setSearch(""); }}>
                  <Icon name="file" /><span>{item.label}</span>
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="documents-content">
          <div className="documents-breadcrumb">Dokumen <Icon name="chevron-right" />
            {folder?.groupLabel} <Icon name="chevron-right" /><strong>{folder?.label}</strong>
          </div>
          <div className="documents-toolbar">
            <label className="documents-search"><Icon name="search" />
              <input type="search" aria-label="Cari nama file" value={search}
                placeholder="Cari nama file dalam folder..."
                onChange={event => setSearch(event.target.value)} />
            </label>
            <select aria-label="Urutkan file" value={sort}
              onChange={event => setSort(event.target.value as "name" | "recent")}>
              <option value="name">Nama A–Z</option><option value="recent">Terbaru</option>
            </select>
            <CtisButton intent="view" icon="refresh-cw"
              onClick={() => setRefresh(value => value + 1)}>
              Muat ulang
            </CtisButton>
            {canSync && indexInfo ? (
              <CtisButton intent="import" icon="refresh-cw" className="documents-sync-button"
                onClick={() => void syncFolder()} busy={syncing}>
                {syncing ? "Menyinkronkan..." : "Sinkronkan Nextcloud"}
              </CtisButton>
            ) : null}
          </div>
          <DocumentUploader key={selected} folderKey={selected}
            folderLabel={folder?.label ?? ""}
            enabled={canUpload} onUploaded={() => setRefresh(value => value + 1)} />
          {indexInfo ? (
            <div className="documents-index-state" role="status">
              <Icon name="layers" />
              <span>{indexInfo.status === "never"
                ? "Indeks belum pernah disinkronkan. File yang sudah diregistrasi tetap terlihat; file lain akan muncul setelah sinkronisasi berhasil."
                : indexInfo.status === "error"
                  ? "Sinkronisasi terakhir gagal. Daftar dan metadata lama tetap dapat dibaca dari PostgreSQL."
                  : "Daftar file dibaca dari PostgreSQL tanpa menunggu Nextcloud."}
                {indexInfo.last_synced_at ? " Sinkron terakhir: " +
                  new Date(indexInfo.last_synced_at).toLocaleString("id-ID") + "." : ""}
              </span>
            </div>
          ) : null}
          {syncError ? <CtisNotice tone="error">{syncError}</CtisNotice> : null}
          {syncFeedback ? <CtisNotice tone="success">{syncFeedback}</CtisNotice> : null}
          {error ? <CtisNotice tone="error">{error}</CtisNotice> : null}
          <CtisTableView className="table-wrap ctis-mobile-table-wrap" view={tableView} onViewChange={setTableView}>
            <table className="data-table documents-table ctis-mobile-card-table">
              <thead><tr>
                <th>Nama File</th><th>Jenis</th><th>Ukuran</th><th>Diubah</th>
                {metadataEnabled ? <th>Status Metadata</th> : null}
                <th>Aksi</th>
              </tr></thead>
              <tbody>
                {visible.map(file => (
                  <tr key={file.kind + ":" + file.name}>
                    <td data-label="Nama file"><div className="documents-file">
                      <Icon name={file.kind === "folder" ? "layers" : "file"} />
                      <span>{file.name}</span>
                    </div></td>
                    <td data-label="Jenis">{file.kind === "folder" ? "Folder"
                      : file.name.includes(".") ? file.name.split(".").pop()?.toUpperCase() : "FILE"}</td>
                    <td data-label="Ukuran">{file.kind === "folder" ? "—" : formatSize(file.size)}</td>
                    <td data-label="Diubah">{formatDate(file.modifiedAt)}</td>
                    {metadataEnabled ? <td data-label="Status metadata">{file.kind === "file" ? (
                      <span className={"documents-registry-status status-" + (file.registry_status ?? "unregistered")}>
                        {status(file.registry_status, (file.registry?.stakeholders.length ?? 0) +
                          (file.registry?.activities.length ?? 0))}
                      </span>
                    ) : "—"}</td> : null}
                    <td data-label="Aksi">{file.kind === "file" ? (
                      <CtisNavLink intent="view" icon="eye" className="documents-view-button"
                        href={documentDetailHref(selected, file.name, file.registry?.id)}>Lihat</CtisNavLink>
                    ) : "—"}</td>
                  </tr>
                ))}
                {loading ? <tr><td className="documents-empty" colSpan={metadataEnabled ? 6 : 5}>
                  {indexInfo ? "Membaca indeks database..." : "Memuat daftar dokumen..."}
                </td></tr> : null}
                {!loading && !error && !visible.length ?
                  <tr><td className="documents-empty" colSpan={metadataEnabled ? 6 : 5}>
                    {files.length ? "Tidak ada file yang cocok dengan pencarian." :
                      "Folder tersedia, belum ada dokumen."}
                  </td></tr> : null}
              </tbody>
            </table>
          </CtisTableView>
          <footer className="documents-footer">
            <span>{visible.length} file/folder</span>
            <span>{error ? "Status metadata belum dapat diperiksa karena pembacaan Nextcloud gagal"
              : loading ? "Memeriksa daftar file dan metadata..."
              : metadataEnabled ? "Relasi di PostgreSQL · File asli tetap di Nextcloud"
              : "Metadata tidak tersedia untuk akun ini atau belum diaktifkan"}</span>
          </footer>
        </div>
      </div>
    </section>
  );
}
