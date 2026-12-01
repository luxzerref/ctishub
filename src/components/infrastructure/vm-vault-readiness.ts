/** Never submit passwords (including account reauthentication) over HTTP.
 * Server-side transport, permission, encryption and reauthentication checks
 * remain mandatory; this is only a UX preflight. */
export async function vmVaultReadiness(assetId: string): Promise<string | null> {
  if (window.location.protocol !== "https:") return "Buka aplikasi melalui HTTPS yang tepercaya sebelum memasukkan password.";
  try {
    const response = await fetch("/api/v1/infrastructure/vm-assets/" + encodeURIComponent(assetId) + "/credential-status", { cache: "no-store" });
    if (!response.ok) return "Status Credential Vault tidak dapat diperiksa. Periksa izin dan koneksi.";
    const body = await response.json() as { data?: { ready: boolean; reason: string | null } };
    if (body.data?.ready) return null;
    if (body.data?.reason === "VAULT_DISABLED") return "Credential Vault belum diaktifkan oleh operator server.";
    if (body.data?.reason === "SECURE_TRANSPORT_REQUIRED") return "HTTPS belum terverifikasi pada server. Hubungi operator.";
    if (body.data?.reason === "CREDENTIAL_STORAGE_UNAVAILABLE") return "Penyimpanan kunci enkripsi belum siap. Hubungi operator.";
    return "Credential Vault belum siap.";
  } catch { return "Credential Vault tidak dapat dijangkau."; }
}
