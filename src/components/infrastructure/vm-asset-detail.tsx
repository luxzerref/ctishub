"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";

import { useReferenceOptions } from "@/components/ui/reference-select";
import { MasterDataBadge } from "@/components/stakeholders/master-data-badge";
import { displayReferenceValue } from "@/modules/reference/catalog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingState } from "@/components/ui/loading-state";
import { VmAssetForm } from "@/components/infrastructure/vm-asset-form";
import { VmCredentialHistory } from "@/components/infrastructure/vm-credential-history";
import { vmVaultReadiness } from "@/components/infrastructure/vm-vault-readiness";
import {
  formatVmDate,
  type VmAssetDto,
  type VmCredentialDto,
  vmStatusClass,
  vmStatusLabel,
} from "@/components/infrastructure/vm-asset-types";

type Tab = "overview" | "credentials" | "history";

export function VmAssetDetail({
  id,
  canUpdate,
  canArchive,
  canRestore,
  canReadCredentials,
  canSetCredentials,
  canRevealCredentials,
  canReadHistory,
}: {
  id: string;
  canUpdate: boolean;
  canArchive: boolean;
  canRestore: boolean;
  canReadCredentials: boolean;
  canSetCredentials: boolean;
  canRevealCredentials: boolean;
  canReadHistory: boolean;
}) {
  const [asset, setAsset] = useState<VmAssetDto | null>(null);
  const { options: osOptions } = useReferenceOptions("vm_operating_system", undefined, true);
  const { options: hypervisorOptions } = useReferenceOptions("vm_hypervisor", undefined, true);
  const { options: environmentOptions } = useReferenceOptions("vm_environment", undefined, true);
  const [credentials, setCredentials] = useState<VmCredentialDto[]>([]);
  const [vaultNotice, setVaultNotice] = useState("");
  const [vaultChecking, setVaultChecking] = useState(false);
  async function openVault(action: () => void) {
    if (vaultChecking) return;
    setVaultChecking(true);
    try {
      const reason = await vmVaultReadiness(id);
      setVaultNotice(reason ?? "");
      if (!reason) action();
    } finally { setVaultChecking(false); }
  }
  const [tab, setTab] = useState<Tab>("overview");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [credentialsLoading, setCredentialsLoading] = useState(false);
  const [credentialsError, setCredentialsError] = useState("");
  const [credentialsLoaded, setCredentialsLoaded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editor, setEditor] = useState<{
    id?: string;
    label: string;
    username: string | null;
  } | null>(null);
  const [reveal, setReveal] = useState<VmCredentialDto | null>(null);
  const [mutating, setMutating] = useState(false);
  const [message, setMessage] = useState("");

  const loadAsset = useCallback(
    async (signal: AbortSignal) => {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(`/api/v1/infrastructure/vm-assets/${encodeURIComponent(id)}`, {
          cache: "no-store",
          signal,
        });
        if (!response.ok) {
          setError(
            response.status === 403
              ? "Akun Anda belum memiliki permission vm-assets:read."
              : response.status === 404
                ? "VM tidak ditemukan atau telah diarsipkan."
                : "Data VM tidak dapat dimuat. Coba kembali.",
          );
          return;
        }
        const result = (await response.json()) as { data: VmAssetDto };
        if (!signal.aborted) setAsset(result.data);
      } catch {
        if (!signal.aborted) setError("Layanan tidak dapat dijangkau. Coba kembali.");
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    },
    [id],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadAsset(controller.signal);
    return () => controller.abort();
  }, [loadAsset, retry]);

  const loadCredentials = useCallback(async () => {
    if (!canReadCredentials) return;
    setCredentialsLoading(true);
    setCredentialsError("");
    try {
      const response = await fetch(
        `/api/v1/infrastructure/vm-assets/${encodeURIComponent(id)}/credentials`,
        { cache: "no-store" },
      );
      const result = (await response.json().catch(() => null)) as {
        data?: VmCredentialDto[];
        error?: { code?: string };
      } | null;
      if (!response.ok || !result?.data) {
        setCredentialsError(
          response.status === 403
            ? "Permission vm-credentials:read diperlukan untuk melihat Credential Vault."
            : "Daftar credential tidak dapat dimuat.",
        );
        return;
      }
      setCredentials(result.data);
      setCredentialsLoaded(true);
    } catch {
      setCredentialsError("Credential Vault tidak dapat dijangkau. Coba kembali.");
    } finally {
      setCredentialsLoading(false);
    }
  }, [canReadCredentials, id]);

  useEffect(() => {
    if (tab === "credentials" && !credentialsLoaded && !credentialsLoading && canReadCredentials) {
      void loadCredentials();
    }
  }, [canReadCredentials, credentialsLoaded, credentialsLoading, loadCredentials, tab]);

  async function archiveAsset(archived: boolean) {
    if (
      !window.confirm(
        archived ? "Arsipkan VM ini? Data tidak akan dihapus." : "Pulihkan VM ini dari arsip?",
      )
    ) {
      return;
    }
    setMutating(true);
    setMessage("");
    try {
      const response = await fetch(
        `/api/v1/infrastructure/vm-assets/${encodeURIComponent(id)}/${archived ? "archive" : "restore"}`,
        { method: "POST" },
      );
      if (!response.ok) {
        setMessage(
          response.status === 403
            ? "Permission arsip VM tidak tersedia."
            : "Status arsip belum berhasil diubah.",
        );
        return;
      }
      if (archived) {
        setAsset((current) =>
          current ? { ...current, archivedAt: new Date().toISOString() } : current,
        );
      } else {
        setRetry((current) => current + 1);
      }
    } catch {
      setMessage("Layanan tidak dapat dijangkau. Coba kembali.");
    } finally {
      setMutating(false);
    }
  }

  if (loading) return <LoadingState label="Memuat detail VM" lines={5} />;
  if (error)
    return <ErrorState description={error} onRetry={() => setRetry((current) => current + 1)} />;
  if (!asset)
    return <EmptyState description="Data VM tidak tersedia." title="VM tidak ditemukan" />;

  return (
    <>
      <p className="vm-back-link">
        <Link href="/infrastructure">← Kembali ke inventaris</Link>
      </p>
      <section className="panel vm-detail-panel">
        <div className="panel-head vm-detail-header">
          <div>
            {asset.assetCode !== asset.id ? <span className="vm-detail-code" title="Referensi inventaris lama">{asset.assetCode}</span> : null}
            <h2>{asset.name}</h2>
            <p>
              {asset.hostname ?? "Hostname belum dicatat"} ·{" "}
              <MasterDataBadge label={displayReferenceValue(asset.environment, environmentOptions, "Environment belum ditetapkan")} tone={environmentOptions.find(row => row.code === asset.environment)?.badgeTone} />
            </p>
          </div>
          <span
            className={`status-chip vm-status-${vmStatusClass(asset.archivedAt ? "archived" : asset.status)}`}
          >
            {asset.archivedAt ? "Arsip" : vmStatusLabel(asset.status)}
          </span>
          <div className="vm-detail-actions">
            {!asset.archivedAt && canUpdate ? (
              <button
                className="action-button secondary"
                onClick={() => setEditing((current) => !current)}
                type="button"
              >
                {editing ? "Tutup edit" : "Edit"}
              </button>
            ) : null}
            {!asset.archivedAt && canArchive ? (
              <button
                className="action-button secondary"
                disabled={mutating}
                onClick={() => void archiveAsset(true)}
                type="button"
              >
                Arsip
              </button>
            ) : null}
            {asset.archivedAt && canRestore ? (
              <button
                className="action-button"
                disabled={mutating}
                onClick={() => void archiveAsset(false)}
                type="button"
              >
                Pulihkan
              </button>
            ) : null}
          </div>
        </div>
        {message ? (
          <p className="form-error vm-detail-message" role="alert">
            {message}
          </p>
        ) : null}
        {editing ? (
          <div className="vm-detail-edit">
            <VmAssetForm
              asset={asset}
              onCancel={() => setEditing(false)}
              onSaved={() => {
                setEditing(false);
                setRetry((current) => current + 1);
              }}
            />
          </div>
        ) : null}
        <div aria-label="Detail inventaris VM" className="vm-detail-tabs" role="tablist">
          <button
            aria-controls="vm-panel-overview"
            aria-selected={tab === "overview"}
            id="vm-tab-overview"
            onClick={() => setTab("overview")}
            role="tab"
            type="button"
          >
            Overview
          </button>
          <button
            aria-controls="vm-panel-credentials"
            aria-selected={tab === "credentials"}
            id="vm-tab-credentials"
            onClick={() => setTab("credentials")}
            role="tab"
            type="button"
          >
            Kredensial
          </button>
          <button
            aria-controls="vm-panel-history"
            aria-selected={tab === "history"}
            id="vm-tab-history"
            onClick={() => setTab("history")}
            role="tab"
            type="button"
          >
            Riwayat Akses
          </button>
        </div>
        <section
          aria-labelledby={`vm-tab-${tab}`}
          className="vm-detail-tab-panel"
          id={`vm-panel-${tab}`}
          role="tabpanel"
        >
          {tab === "overview" ? (
            <div aria-label="Detail VM" className="stakeholder-detail-grid vm-overview-grid">
              <div>
                <dt>Nama VM</dt>
                <dd>{asset.name}</dd>
              </div>
              <div>
                <dt>Hostname</dt>
                <dd>{asset.hostname ?? "—"}</dd>
              </div>
              <div>
                <dt>IP Address</dt>
                <dd>{asset.ipAddress ?? "—"}</dd>
              </div>
              <div>
                <dt>Username</dt>
                <dd>{asset.username ?? "—"}</dd>
              </div>
              <div>
                <dt>Operating System</dt>
                <dd><MasterDataBadge label={displayReferenceValue(asset.operatingSystem, osOptions)} tone={osOptions.find(row => row.code === asset.operatingSystem)?.badgeTone} /></dd>
              </div>
              <div>
                <dt>Hypervisor</dt>
                <dd><MasterDataBadge label={displayReferenceValue(asset.hypervisor, hypervisorOptions)} tone={hypervisorOptions.find(row => row.code === asset.hypervisor)?.badgeTone} /></dd>
              </div>
              <div>
                <dt>Environment</dt>
                <dd><MasterDataBadge label={displayReferenceValue(asset.environment, environmentOptions)} tone={environmentOptions.find(row => row.code === asset.environment)?.badgeTone} /></dd>
              </div>
              <div>
                <dt>Spesifikasi</dt>
                <dd>
                  {asset.vCPU ? `${asset.vCPU} vCPU` : "—"} ·{" "}
                  {asset.ramGB ? `${asset.ramGB} GB RAM` : "RAM —"} ·{" "}
                  {asset.storageGB ? `${asset.storageGB} GB Storage` : "Storage —"}
                </dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd>{asset.archivedAt ? "Arsip" : vmStatusLabel(asset.status)}</dd>
              </div>
              <div>
                <dt>Lokasi</dt>
                <dd>{asset.location ?? "—"}</dd>
              </div>
              <div>
                <dt>Pemilik / PIC</dt>
                <dd>{asset.owner ?? "—"}</dd>
              </div>
              <div>
                <dt>Keterangan</dt>
                <dd>{asset.notes ?? "—"}</dd>
              </div>
              <div>
                <dt>Dibuat</dt>
                <dd>{formatVmDate(asset.createdAt)}</dd>
              </div>
              <div>
                <dt>Diperbarui</dt>
                <dd>{formatVmDate(asset.updatedAt)}</dd>
              </div>
              <div>
                <dt>Diarsipkan</dt>
                <dd>{formatVmDate(asset.archivedAt)}</dd>
              </div>
            </div>
          ) : null}
          {tab === "credentials" ? (
            <section aria-labelledby="vm-credentials-title" className="vm-vault-section">
              <div className="vm-vault-heading">
                <div>
                  <h3 id="vm-credentials-title">Credential Vault</h3>
                  <p>Password tidak ditampilkan dalam daftar credential.</p>
                </div>
                {canSetCredentials && !asset.archivedAt ? (
                  <button
                    className="action-button"
                    disabled={vaultChecking}
                    onClick={() => void openVault(() => setEditor({ label: "", username: null }))}
                    type="button"
                  >
                    + Set Credential
                  </button>
                ) : null}
              </div>
              {vaultNotice ? <p className="form-error" role="alert">{vaultNotice}</p> : null}
              {!canReadCredentials ? (
                <p className="vm-inline-notice" role="status">
                  Permission vm-credentials:read diperlukan untuk melihat status credential.
                </p>
              ) : credentialsLoading ? (
                <LoadingState label="Memuat status credential" lines={2} />
              ) : credentialsError ? (
                <div className="vm-inline-error" role="alert">
                  <p>{credentialsError}</p>
                  <button
                    className="tiny-button"
                    onClick={() => void loadCredentials()}
                    type="button"
                  >
                    Coba lagi
                  </button>
                </div>
              ) : credentials.length === 0 ? (
                <EmptyState
                  description="Belum ada credential yang terdaftar pada VM ini."
                  title="Credential belum tersedia"
                />
              ) : (
                <div className="vm-credential-list">
                  {credentials.map((credential) => (
                    <article className="vm-credential-card" key={credential.id}>
                      <div>
                        <strong>{credential.label}</strong>
                        <span>{credential.username ?? "Username tidak dicatat"}</span>
                        <small>Diperbarui {formatVmDate(credential.updatedAt)}</small>
                      </div>
                      <span
                        className="vm-credential-masked"
                        aria-label="Password tersimpan terenkripsi"
                      >
                        ••••••••••••
                      </span>
                      <div className="vm-row-actions">
                        {canRevealCredentials ? (
                          <button disabled={vaultChecking || Boolean(asset.archivedAt)} onClick={() => void openVault(() => setReveal(credential))} type="button">
                            Reveal
                          </button>
                        ) : null}
                        {canSetCredentials && !asset.archivedAt ? (
                          <button
                            disabled={vaultChecking}
                            onClick={() => void openVault(() => setEditor({
                                id: credential.id,
                                label: credential.label,
                                username: credential.username,
                              }))}
                            type="button"
                          >
                            Rotasi
                          </button>
                        ) : null}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          ) : null}
          {tab === "history" ? (
            <VmCredentialHistory assetId={id} allowed={canReadHistory} />
          ) : null}
        </section>
      </section>
      {editor ? (
        <CredentialEditor
          assetId={id}
          credential={editor}
          onClose={() => setEditor(null)}
          onSaved={() => {
            setEditor(null);
            setCredentialsLoaded(false);
            void loadCredentials();
          }}
        />
      ) : null}
      {reveal ? (
        <CredentialReveal assetId={id} credential={reveal} onClose={() => setReveal(null)} />
      ) : null}
    </>
  );
}

function CredentialEditor({
  assetId,
  credential,
  onClose,
  onSaved,
}: {
  assetId: string;
  credential: { id?: string; label: string; username: string | null };
  onClose: () => void;
  onSaved: () => void;
}) {
  const [label, setLabel] = useState(credential.label);
  const [username, setUsername] = useState(credential.username ?? "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      const reason = await vmVaultReadiness(assetId);
      if (reason) { setPassword(""); setError(reason); return; }
      const response = await fetch(
        `/api/v1/infrastructure/vm-assets/${encodeURIComponent(assetId)}/credentials${credential.id ? `/${encodeURIComponent(credential.id)}` : ""}`,
        {
          method: credential.id ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            label: label.trim(),
            username: username.trim() || null,
            password,
          }),
        },
      );
      const result = (await response.json().catch(() => null)) as {
        error?: { code?: string };
      } | null;
      if (!response.ok) {
        setError(
          result?.error?.code === "SECURE_TRANSPORT_REQUIRED"
            ? "Set/rotasi password dinonaktifkan: jalur HTTPS aman belum dikonfigurasi."
            : response.status === 403
              ? "Akun Anda belum memiliki permission vm-credentials:set."
              : result?.error?.code === "CONFLICT"
                ? "Label credential tersebut sudah digunakan pada VM ini."
                : "Credential belum berhasil disimpan. Periksa input dan coba kembali.",
        );
        return;
      }
      setPassword("");
      onSaved();
    } catch {
      setError("Layanan tidak dapat dijangkau. Coba kembali.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <section
        aria-labelledby="vm-credential-editor-title"
        aria-modal="true"
        className="modal vm-secret-modal"
        role="dialog"
      >
        <div className="modal-head">
          <div>
            <span className="vm-detail-code">CREDENTIAL VAULT</span>
            <h2 id="vm-credential-editor-title">
              {credential.id ? "Rotasi Password" : "Set Credential"}
            </h2>
            <p>Secret dikirim hanya ke endpoint Vault melalui jalur komunikasi yang diizinkan.</p>
          </div>
          <button
            aria-label="Tutup form credential"
            className="modal-close"
            disabled={saving}
            onClick={onClose}
            type="button"
          >
            ×
          </button>
        </div>
        <form className="form-grid" onSubmit={submit}>
          <label className="field">
            Label
            <input
              autoComplete="off"
              maxLength={120}
              onChange={(event) => setLabel(event.target.value)}
              required
              value={label}
            />
          </label>
          <label className="field">
            Username
            <input
              autoComplete="off"
              maxLength={160}
              onChange={(event) => setUsername(event.target.value)}
              value={username}
            />
          </label>
          <label className="field">
            Password
            <input
              autoComplete="new-password"
              maxLength={4096}
              onChange={(event) => setPassword(event.target.value)}
              required
              type="password"
              value={password}
            />
          </label>
          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="form-actions">
            <button
              className="action-button secondary"
              disabled={saving}
              onClick={onClose}
              type="button"
            >
              Batal
            </button>
            <button
              className="action-button"
              disabled={saving || !label.trim() || !password}
              type="submit"
            >
              {saving ? "Menyimpan…" : credential.id ? "Rotasi password" : "Simpan credential"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function CredentialReveal({
  assetId,
  credential,
  onClose,
}: {
  assetId: string;
  credential: VmCredentialDto;
  onClose: () => void;
}) {
  const [reauthPassword, setReauthPassword] = useState("");
  const [secret, setSecret] = useState("");
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  async function revealSecret(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setError("");
    setLoading(true);
    try {
      const reason = await vmVaultReadiness(assetId);
      if (reason) { setReauthPassword(""); setError(reason); return; }
      const response = await fetch(
        `/api/v1/infrastructure/vm-assets/${encodeURIComponent(assetId)}/credentials/${encodeURIComponent(credential.id)}/reveal`,
        {
          method: "POST",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reauth_password: reauthPassword }),
        },
      );
      const result = (await response.json().catch(() => null)) as {
        data?: { password?: string };
        error?: { code?: string };
      } | null;
      if (!response.ok || typeof result?.data?.password !== "string") {
        setError(
          result?.error?.code === "SECURE_TRANSPORT_REQUIRED"
            ? "Reveal dinonaktifkan: jalur HTTPS aman belum dikonfigurasi."
            : result?.error?.code === "REAUTHENTICATION_REQUIRED"
              ? "Autentikasi ulang gagal. Pastikan password akun benar."
              : response.status === 403
                ? "Akun Anda belum memiliki permission vm-credentials:reveal."
                : "Password tidak dapat di-reveal. Coba kembali.",
        );
        return;
      }
      setSecret(result.data.password);
      setReauthPassword("");
      setVisible(false);
    } catch {
      setError("Layanan tidak dapat dijangkau. Coba kembali.");
    } finally {
      setLoading(false);
    }
  }

  async function copySecret() {
    try {
      await navigator.clipboard.writeText(secret);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Clipboard tidak tersedia pada browser ini.");
    }
  }

  function close() {
    setSecret("");
    setReauthPassword("");
    setVisible(false);
    onClose();
  }

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !loading) close();
      }}
    >
      <section
        aria-labelledby="vm-credential-reveal-title"
        aria-modal="true"
        className="modal vm-secret-modal"
        role="dialog"
      >
        <div className="modal-head">
          <div>
            <span className="vm-detail-code">REAUTHENTICATION REQUIRED</span>
            <h2 id="vm-credential-reveal-title">Reveal Credential</h2>
            <p>{credential.label} · setiap reveal diaudit.</p>
          </div>
          <button
            aria-label="Tutup reveal password"
            className="modal-close"
            disabled={loading}
            onClick={close}
            type="button"
          >
            ×
          </button>
        </div>
        {!secret ? (
          <form className="form-grid" onSubmit={revealSecret}>
            <label className="field">
              Password akun CTIS
              <input
                autoComplete="current-password"
                onChange={(event) => setReauthPassword(event.target.value)}
                required
                type="password"
                value={reauthPassword}
              />
            </label>
            {error ? (
              <p className="form-error" role="alert">
                {error}
              </p>
            ) : null}
            <div className="form-actions">
              <button
                className="action-button secondary"
                disabled={loading}
                onClick={close}
                type="button"
              >
                Batal
              </button>
              <button className="action-button" disabled={loading || !reauthPassword} type="submit">
                {loading ? "Memverifikasi…" : "Autentikasi ulang"}
              </button>
            </div>
          </form>
        ) : (
          <div className="vm-revealed-secret">
            <label className="field" htmlFor="vm-revealed-password">
              Password (masked by default)
            </label>
            <div className="vm-secret-value">
              <input
                id="vm-revealed-password"
                readOnly
                type={visible ? "text" : "password"}
                value={secret}
              />
              <button
                className="tiny-button"
                onClick={() => setVisible((current) => !current)}
                type="button"
              >
                {visible ? "Mask" : "Tampilkan"}
              </button>
            </div>
            {error ? (
              <p className="form-error" role="alert">
                {error}
              </p>
            ) : null}
            {copied ? (
              <p className="vm-copy-status" role="status">
                Password disalin ke clipboard.
              </p>
            ) : null}
            <div className="form-actions">
              <button className="action-button secondary" onClick={close} type="button">
                Tutup & hapus secret
              </button>
              <button className="action-button" onClick={() => void copySecret()} type="button">
                Copy Password
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
