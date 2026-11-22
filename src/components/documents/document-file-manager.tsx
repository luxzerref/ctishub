"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { Icon } from "@/components/ui/icon";
import { DocumentUploader, type DocumentUploadScopes } from "@/components/documents/document-uploader";
import { documentGroups, resolveDocumentFolder, type DocumentFile } from "@/modules/documents/catalog";

type Listing = { data?: { files: DocumentFile[] }; error?: { message: string } };

function formatSize(size: number | null): string {
  if (size === null) return "—";
  if (size < 1024) return size + " B";
  if (size < 1024 ** 2) return (size / 1024).toFixed(1) + " KB";
  return (size / 1024 ** 2).toFixed(1) + " MB";
}
function formatDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "—" : date.toLocaleDateString("id-ID");
}

export function DocumentFileManager({ uploadScopes }: { uploadScopes: DocumentUploadScopes }) {
  const [selected, setSelected] = useState("nda-pks");
  const [files, setFiles] = useState<DocumentFile[]>([]);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<"name" | "recent">("name");
  const [loading, setLoading] = useState(true);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const folder = resolveDocumentFolder(selected);
  const canUpload = uploadScopes.enabled && !!folder &&
    (folder.key === "nda-pks" ? uploadScopes.nda :
      folder.group === "stakeholder" ? uploadScopes.stakeholder : uploadScopes.internal);

  const load = useCallback(async (signal: AbortSignal) => {
    setLoading(true);
    setConnected(false);
    setFiles([]);
    setError("");
    try {
      const response = await fetch("/api/v1/documents/nextcloud?folder=" + encodeURIComponent(selected),
        { signal, cache: "no-store" });
      const json = await response.json() as Listing;
      if (!response.ok) throw new Error(json.error?.message ?? "Gagal mengambil daftar dokumen.");
      if (!signal.aborted) {
        setFiles(json.data?.files ?? []);
        setConnected(true);
      }
    } catch (cause) {
      if (!signal.aborted) setError(cause instanceof Error ? cause.message : "Gagal menghubungi Nextcloud.");
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, [selected]);
  useEffect(() => {
    const abort = new AbortController();
    void load(abort.signal);
    return () => abort.abort();
  }, [load, refresh]);

  const visible = useMemo(() => files.filter(item => item.name.toLocaleLowerCase("id")
    .includes(search.trim().toLocaleLowerCase("id"))).sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "folder" ? -1 : 1;
    return sort === "recent" ? (b.modifiedAt ?? "").localeCompare(a.modifiedAt ?? "")
      : a.name.localeCompare(b.name, "id");
  }), [files, search, sort]);

  return (
    <section className="panel documents-panel" aria-labelledby="document-manager-heading">
      <div className="panel-head">
        <div><h2 id="document-manager-heading">FILE MANAGER</h2>
          <p>Nextcloud / [ JUSTCTIS-HUB ] · 12 kategori dokumen</p>
        </div>
        <span className={"documents-connection " + (connected ? "online" : "")}>
          {connected ? "NEXTCLOUD TERHUBUNG" : loading ? "MEMUAT..." : "TIDAK TERHUBUNG"}
        </span>
      </div>
      <div className="documents-layout">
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
          <div className="documents-breadcrumb">
            Dokumen <Icon name="chevron-right" />{folder?.groupLabel}
            <Icon name="chevron-right" /><strong>{folder?.label}</strong>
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
            <button type="button" className="action-button secondary"
              onClick={() => setRefresh(current => current + 1)}>
              <Icon name="refresh-cw" />Muat ulang
            </button>
          </div>
          <DocumentUploader key={selected} folderKey={selected} folderLabel={folder?.label ?? ""}
            enabled={canUpload} onUploaded={() => setRefresh(value => value + 1)} />
          {error ? <p className="documents-error" role="alert">{error}</p> : null}
          <div className="table-wrap">
            <table className="data-table documents-table">
              <thead><tr><th>Nama File</th><th>Jenis</th><th>Ukuran</th><th>Diubah</th></tr></thead>
              <tbody>
                {visible.map(file => (
                  <tr key={file.fileId ?? file.kind + ":" + file.name}>
                    <td><div className="documents-file"><Icon name={file.kind === "folder" ? "layers" : "file"} />
                      <span>{file.name}</span></div></td>
                    <td>{file.kind === "folder" ? "Folder" : file.name.includes(".")
                      ? file.name.split(".").pop()?.toUpperCase() : "FILE"}</td>
                    <td>{file.kind === "folder" ? "—" : formatSize(file.size)}</td>
                    <td>{formatDate(file.modifiedAt)}</td>
                  </tr>
                ))}
                {loading ? <tr><td className="documents-empty" colSpan={4}>Membaca folder Nextcloud...</td></tr> : null}
                {!loading && !error && !visible.length ?
                  <tr><td className="documents-empty" colSpan={4}>
                    {files.length ? "Tidak ada file yang cocok dengan pencarian." :
                      "Folder tersedia, belum ada dokumen."}
                  </td></tr> : null}
              </tbody>
            </table>
          </div>
          <footer className="documents-footer">
            <span>{visible.length} file/folder</span>
            <span>Pengaitan metadata stakeholder/kegiatan: tahap berikutnya</span>
          </footer>
        </div>
      </div>
    </section>
  );
}
