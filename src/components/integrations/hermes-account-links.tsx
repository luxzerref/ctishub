"use client";

import { useCallback, useEffect, useState } from "react";

type LinkOverview = {
  integration_available: boolean;
  linked_accounts: Array<{ link_id: string; linked_at: string }>;
  pending_approvals: Array<{ challenge_id: string; expires_at: string; asserted_at: string | null }>;
};

type ApiResult<T> = { data: T } | { error?: { code?: string } };

async function readResponse<T>(response: Response): Promise<T> {
  const result = (await response.json()) as ApiResult<T>;
  if (!response.ok || !("data" in result)) {
    const code = "error" in result ? result.error?.code : undefined;
    throw new Error(code === "INTEGRATION_DISABLED" ? "Integrasi belum diaktifkan oleh operator." : "Permintaan tidak dapat diproses.");
  }
  return result.data;
}

export function HermesAccountLinks() {
  const [overview, setOverview] = useState<LinkOverview | null>(null);
  const [challenge, setChallenge] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async (signal?: AbortSignal) => {
    try {
      setError("");
      const response = await fetch("/api/v1/integrations/hermes/v1/account-links", {
        cache: "no-store",
        signal,
      });
      setOverview(await readResponse<LinkOverview>(response));
    } catch (reason) {
      if (reason instanceof DOMException && reason.name === "AbortError") return;
      setError(reason instanceof Error ? reason.message : "Status integrasi tidak dapat dimuat.");
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal);
    return () => controller.abort();
  }, [refresh]);

  async function createChallenge() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/v1/integrations/hermes/v1/account-links/challenges", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const result = await readResponse<{ challenge: string }>(response);
      setChallenge(result.challenge);
      setNotice("Kirim challenge ini ke bot melalui private chat. Persetujuan tetap harus dilakukan di CTIS.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Challenge tidak dapat dibuat.");
    } finally {
      setBusy(false);
    }
  }

  async function approve(challengeId: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(
        `/api/v1/integrations/hermes/v1/account-links/${encodeURIComponent(challengeId)}/approve`,
        { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" },
      );
      await readResponse(response);
      setNotice("Akun Telegram berhasil ditautkan.");
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Persetujuan tidak dapat diproses.");
    } finally {
      setBusy(false);
    }
  }

  async function revoke(linkId: string) {
    if (!window.confirm("Cabut tautan Telegram untuk akun ini?")) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(
        `/api/v1/integrations/hermes/v1/account-links/${encodeURIComponent(linkId)}`,
        { method: "DELETE" },
      );
      await readResponse(response);
      setNotice("Tautan Telegram telah dicabut.");
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Tautan tidak dapat dicabut.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="hermes-link-title" className="panel" style={{ maxWidth: 900 }}>
      <div className="panel-head">
        <div>
          <h2 id="hermes-link-title">Akun Telegram CTIS</h2>
          <p>Penautan memerlukan challenge native Telegram dan persetujuan eksplisit dalam sesi CTIS ini.</p>
        </div>
        <button className="btn-small" disabled={busy} onClick={() => void refresh()} type="button">
          Muat ulang
        </button>
      </div>
      <div style={{ display: "grid", gap: 18, padding: 18 }}>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        {notice ? <p aria-live="polite" role="status">{notice}</p> : null}
        <p>
          Status: <strong>{overview?.integration_available ? "tersedia" : "belum aktif / belum dikonfigurasi"}</strong>
        </p>
        <div>
          <button className="btn-small" disabled={busy || !overview?.integration_available} onClick={() => void createChallenge()} type="button">
            Buat challenge tautan
          </button>
          {challenge ? (
            <p>
              Challenge sekali pakai (berlaku 10 menit): <code>{challenge}</code>
              <br />
              Kirim ke bot: <code>/ctis link {challenge}</code>
            </p>
          ) : null}
        </div>

        <div>
          <h3>Menunggu persetujuan</h3>
          {overview?.pending_approvals.length ? (
            <ul>
              {overview.pending_approvals.map((pending) => (
                <li key={pending.challenge_id} style={{ marginBlock: 10 }}>
                  Diterima {pending.asserted_at ? new Date(pending.asserted_at).toLocaleString("id-ID") : "—"} ·
                  {" "}kedaluwarsa {new Date(pending.expires_at).toLocaleString("id-ID")}{" "}
                  <button className="btn-small" disabled={busy} onClick={() => void approve(pending.challenge_id)} type="button">
                    Setujui tautan
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p>Tidak ada permintaan penautan yang menunggu.</p>
          )}
        </div>

        <div>
          <h3>Tautan aktif</h3>
          {overview?.linked_accounts.length ? (
            <ul>
              {overview.linked_accounts.map((link) => (
                <li key={link.link_id} style={{ marginBlock: 10 }}>
                  Terhubung {new Date(link.linked_at).toLocaleString("id-ID")}{" "}
                  <button className="btn-small" disabled={busy} onClick={() => void revoke(link.link_id)} type="button">
                    Cabut tautan
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p>Belum ada akun Telegram tertaut.</p>
          )}
        </div>
      </div>
    </section>
  );
}
