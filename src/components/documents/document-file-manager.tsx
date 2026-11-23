"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { Icon } from "@/components/ui/icon";
import { DocumentUploader, type DocumentUploadScopes } from "@/components/documents/document-uploader";
import { DocumentRegistryEditor } from "@/components/documents/document-registry-editor";
import { DocumentRelinkPanel } from "@/components/documents/document-relink-panel";
import { DocumentFileActions, documentFileUrl, type DocumentFileActionScopes } from "@/components/documents/document-file-actions";
import type { DocumentManagedFile } from "@/modules/documents/registry-types";
import { documentGroups, resolveDocumentFolder, type DocumentFile } from "@/modules/documents/catalog";

type ListedFile = DocumentFile & Partial<Pick<DocumentManagedFile, "registry_status" | "registry">>;
type Listing = { data?: { files: ListedFile[]; metadata_enabled?: boolean }; error?: { message: string } };
export type DocumentRegistryScopes = { enabled: boolean; canManage: boolean; relinkEnabled: boolean };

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

export function DocumentFileManager({
  uploadScopes, registryScopes, fileActionScopes,
}: {
  uploadScopes: DocumentUploadScopes;
  registryScopes: DocumentRegistryScopes;
  fileActionScopes: DocumentFileActionScopes;
}) {
  const [selected, setSelected] = useState("nda-pks");
  const [files, setFiles] = useState<ListedFile[]>([]);
  const [metadataEnabled, setMetadataEnabled] = useState(false);
  const [editingFile, setEditingFile] = useState<string | null>(null);
  const [relinkFile, setRelinkFile] = useState<string | null>(null);
  const [previewFile, setPreviewFile] = useState<string | null>(null);
  const [registryFeedback, setRegistryFeedback] = useState("");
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
  const canRegister = registryScopes.enabled && registryScopes.canManage && !!folder &&
    (folder.key === "nda-pks" ? uploadScopes.nda :
      folder.group === "stakeholder" ? uploadScopes.stakeholder : uploadScopes.internal);

  const viewEnabled = fileActionScopes.viewEnabled && registryScopes.canManage && !!folder &&
    (folder.key === "nda-pks" ? fileActionScopes.ndaRead :
      folder.group === "stakeholder" ? fileActionScopes.stakeholderRead : fileActionScopes.internalRead);
  const archiveEnabled = fileActionScopes.archiveEnabled && canRegister && !!folder &&
    (folder.key === "nda-pks" ? fileActionScopes.ndaWrite :
      folder.group === "stakeholder" ? fileActionScopes.stakeholderWrite : fileActionScopes.internalWrite);
  const canRelink = registryScopes.relinkEnabled && canRegister && metadataEnabled;
  const showActions = (metadataEnabled && canRegister) || viewEnabled || archiveEnabled;

  const load = useCallback(async (signal: AbortSignal) => {
    setLoading(true);
    setConnected(false);
    setFiles([]);
    setMetadataEnabled(false);
    setError("");
    try {
      const response = await fetch("/api/v1/documents/nextcloud?folder=" + encodeURIComponent(selected),
        { signal, cache: "no-store" });
      const json = await response.json() as Listing;
      if (!response.ok) throw new Error(json.error?.message ?? "Gagal mengambil daftar dokumen.");
      if (!signal.aborted) {
        setFiles(json.data?.files ?? []);
        setMetadataEnabled(json.data?.metadata_enabled === true);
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
                  onClick={() => {
                    setSelected(item.key);
                    setSearch("");
                    setEditingFile(null);
                    setRelinkFile(null);
                    setPreviewFile(null);
                    setRegistryFeedback("");
                  }}>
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
            enabled={canUpload} onUploaded={() => {
              setEditingFile(null);
              setRefresh(value => value + 1);
            }} />
          {registryFeedback ? <p className="documents-success" role="status">{registryFeedback}</p> : null}
          {previewFile && viewEnabled ? (
            <section className="documents-preview-panel" aria-label="Pratinjau PDF">
              <div className="documents-preview-head">
                <strong>Pratinjau · {previewFile}</strong>
                <div>
                  <a className="action-button secondary"
                    href={documentFileUrl(selected, previewFile, "preview")}
                    rel="noopener noreferrer" target="_blank">Buka Tab Baru</a>
                  <button className="action-button secondary" type="button"
                    onClick={() => setPreviewFile(null)}>Tutup</button>
                </div>
              </div>
              <iframe key={selected + ":" + previewFile} title={"Pratinjau " + previewFile}
                src={documentFileUrl(selected, previewFile, "preview")}
                referrerPolicy="no-referrer" loading="lazy" />
              <small>Pratinjau hanya untuk PDF. Data dikirim melalui backend JUSTCTIS.</small>
            </section>
          ) : null}
          {relinkFile && canRelink && files.some(item => item.name === relinkFile &&
            item.registry_status === "missing" && !!item.registry) ? (
            <DocumentRelinkPanel key={selected + ":" + relinkFile}
              file={files.find(item => item.name === relinkFile &&
                item.registry_status === "missing") as DocumentManagedFile}
              onClose={() => setRelinkFile(null)}
              onSaved={() => {
                setRegistryFeedback("Tautan file berhasil diperbaiki; metadata dan relasi tetap tersimpan.");
                setRelinkFile(null);
                setRefresh(value => value + 1);
              }} />
          ) : null}
          {editingFile && canRegister && metadataEnabled ? (
            <DocumentRegistryEditor key={selected + ":" + editingFile}
              folderKey={selected}
              file={files.find(item => item.kind === "file" && item.name === editingFile) as DocumentManagedFile}
              onClose={() => setEditingFile(null)}
              onSaved={() => {
                setRegistryFeedback("Metadata dokumen dan relasi berhasil disimpan.");
                setEditingFile(null);
                setRefresh(value => value + 1);
              }} />
          ) : null}
          {error ? <p className="documents-error" role="alert">{error}</p> : null}
          <div className="table-wrap">
            <table className="data-table documents-table">
              <thead><tr>
                <th>Nama File</th><th>Jenis</th><th>Ukuran</th><th>Diubah</th>
                {metadataEnabled ? <th>Status Metadata</th> : null}
                {showActions ? <th>Aksi</th> : null}
              </tr></thead>
              <tbody>
                {visible.map(file => (
                  <tr key={file.fileId ?? file.kind + ":" + file.name}>
                    <td><div className="documents-file"><Icon name={file.kind === "folder" ? "layers" : "file"} />
                      <span>{file.name}</span></div></td>
                    <td>{file.kind === "folder" ? "Folder" : file.name.includes(".")
                      ? file.name.split(".").pop()?.toUpperCase() : "FILE"}</td>
                    <td>{file.kind === "folder" ? "—" : formatSize(file.size)}</td>
                    <td>{formatDate(file.modifiedAt)}</td>
                    {metadataEnabled ? <td>
                      {file.kind === "folder" ? "—" : (
                        <span className={"documents-registry-status status-" + (file.registry_status ?? "unregistered")}>
                          {file.registry_status === "linked"
                            ? "Terkait · " + ((file.registry?.stakeholders.length ?? 0) +
                                (file.registry?.activities.length ?? 0)) + " relasi"
                            : file.registry_status === "unlinked" ? "Belum Dikaitkan"
                            : file.registry_status === "archiving" ? "Sedang Diarsipkan"
                            : file.registry_status === "changed" ? "Perlu Peninjauan"
                            : file.registry_status === "missing" ? "File Tidak Ditemukan"
                            : "Belum Diregistrasi"}
                        </span>
                      )}
                      {file.registry && file.registry_status !== "missing" ? (
                        <small className="documents-registry-title">{file.registry.title}</small>
                      ) : null}
                    </td> : null}
                    {showActions ? <td>
                      <div className="documents-row-actions">
                        {metadataEnabled && canRegister && file.kind === "file" &&
                         file.registry_status !== "changed" &&
                         file.registry_status !== "missing" &&
                         file.registry_status !== "archiving" ? (
                          <button className="action-button secondary documents-register-button" type="button"
                            onClick={() => {
                              setEditingFile(current => current === file.name ? null : file.name);
                              setRegistryFeedback("");
                            }}>
                            {file.registry ? "Metadata" : "Registrasi"}
                          </button>
                        ) : null}
                        {canRelink && file.kind === "file" &&
                          file.registry_status === "missing" && !!file.registry ? (
                          <button className="action-button secondary documents-relink-trigger"
                            type="button" onClick={() => {
                              setRelinkFile(current => current === file.name ? null : file.name);
                              setEditingFile(null);
                              setPreviewFile(null);
                              setRegistryFeedback("");
                            }}>
                            <Icon name="refresh-cw" />Perbaiki Tautan
                          </button>
                        ) : null}
                        <DocumentFileActions folderKey={selected} file={file}
                          allowRead={viewEnabled && file.registry_status !== "missing" &&
                            file.registry_status !== "archiving"}
                          allowArchive={archiveEnabled}
                          onPreview={() => setPreviewFile(file.name)}
                          onArchived={message => {
                            setPreviewFile(null);
                            setEditingFile(null);
                            setRegistryFeedback(message);
                            setRefresh(value => value + 1);
                          }} />
                      </div>
                    </td> : null}
                  </tr>
                ))}
                {loading ? <tr><td className="documents-empty"
                  colSpan={4 + Number(metadataEnabled) + Number(showActions)}>
                  Membaca folder Nextcloud...</td></tr> : null}
                {!loading && !error && !visible.length ?
                  <tr><td className="documents-empty"
                    colSpan={4 + Number(metadataEnabled) + Number(showActions)}>
                    {files.length ? "Tidak ada file yang cocok dengan pencarian." :
                      "Folder tersedia, belum ada dokumen."}
                  </td></tr> : null}
              </tbody>
            </table>
          </div>
          <footer className="documents-footer">
            <span>{visible.length} file/folder</span>
            <span>{metadataEnabled ? "Relasi di PostgreSQL · File asli tetap di Nextcloud" :
              "Registrasi metadata belum diaktifkan pada server"}</span>
          </footer>
        </div>
      </div>
    </section>
  );
}
