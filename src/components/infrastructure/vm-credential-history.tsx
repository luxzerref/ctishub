"use client";

import { useEffect, useState } from "react";
import { CtisButton } from "@/components/ui/ctis-actions";
import { LoadingState } from "@/components/ui/loading-state";
import { EmptyState } from "@/components/ui/empty-state";
import { MasterDataBadge } from "@/components/stakeholders/master-data-badge";
import { formatJakartaDateTime } from "@/modules/activities/time";

type Entry = { id: string; action: string; activity: string; credential_label: string; actor_name: string; created_at: string };

export function VmCredentialHistory({ assetId, allowed }: { assetId: string; allowed: boolean }) {
  const [rows, setRows] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!allowed) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    void (async () => {
      try {
        const response = await fetch("/api/v1/infrastructure/vm-assets/" + encodeURIComponent(assetId) + "/credential-history", { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error("history");
        const body = await response.json() as { data: Entry[] };
        if (!controller.signal.aborted) setRows(body.data);
      } catch {
        if (!controller.signal.aborted) { setRows([]); setError("Riwayat akses tidak dapat dimuat. Periksa izin akses dan coba lagi."); }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();
    return () => controller.abort();
  }, [assetId, allowed, retry]);
  if (!allowed) return <p className="vm-inline-notice">Riwayat akses memerlukan izin baca metadata credential dan audit Administrasi.</p>;
  return <section className="vm-vault-section" aria-label="Riwayat akses Credential Vault">
    <div className="vm-vault-heading">
      <div><h3>Riwayat Akses Credential</h3><p>100 catatan audit terbaru untuk VM ini. Bukan riwayat login SSH atau aktivitas sistem operasi. Label adalah nama credential saat ini.</p></div>
      <CtisButton intent="view" icon="refresh-cw" disabled={loading} onClick={() => setRetry(n => n + 1)}>Muat ulang</CtisButton>
    </div>
    {loading ? <LoadingState label="Memuat riwayat akses" lines={3} /> : error ? <p className="form-error" role="alert">{error}</p> :
      !rows.length ? <EmptyState title="Belum ada riwayat akses" description="Belum ada aktivitas credential yang tercatat untuk VM ini." /> :
      <div className="table-wrap"><table className="data-table vm-history-table">
        <thead><tr><th scope="col">Waktu (WIB)</th><th scope="col">Pengguna</th><th scope="col">Credential</th><th scope="col">Aktivitas</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.id}>
          <td><time dateTime={row.created_at}>{formatJakartaDateTime(row.created_at)}</time></td>
          <td>{row.actor_name}</td><td>{row.credential_label}</td>
          <td><MasterDataBadge label={row.activity} fallback={row.action === "vm_credential.reveal_failed" || row.action === "vm_credential.reveal_denied" ? "health" : row.action === "vm_credential.reveal_attempted" ? "energy" : "finance"} /></td>
        </tr>)}</tbody>
      </table></div>}
  </section>;
}
