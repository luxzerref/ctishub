# QA Credential Vault: safe activation and access history

The web interface checks readiness before showing password entry and again before
submitting set/rotation/reveal. This does not enable the vault. HTTPS, server
enablement, and a usable current key remain prerequisites. Do not submit secrets
over HTTP, disable TLS verification, or trust a forwarded header from clients.

## QA deployment prerequisites

- Use an internal HTTPS hostname or IP certificate trusted by every client.
- If using a TLS-terminating proxy, bind the Next.js backend to loopback or
  otherwise block all bypass routes. The proxy must overwrite X-Forwarded-Proto
  with the actual client protocol and forward only the intended host.
- Only after those conditions hold may the operator set CTIS_TRUST_PROXY_TLS=true
  for the proxy deployment. Set CTIS_VM_CREDENTIALS_ENABLED=true when ready.
- Use a private directory outside the checkout, owned by the app OS user
  (0700), containing kek-vN.key (0600), exactly 32 random bytes. Set
  CTIS_VM_CREDENTIAL_KEY_DIR and CTIS_VM_CREDENTIAL_CURRENT_KEY_VERSION.
  Never overwrite existing keys; inspect existing key versions before any
  provisioning. Back up keys separately with secure access controls.
- Keep VM credential set/read/reveal permissions separate. Reveal always
  requires the current JUSTCTIS account password; do not grant by default.
- Existing client auth cookie and application public URL configuration must
  match HTTPS. Verify TLS and direct-backend isolation before using real secrets.

## Access history

The new read endpoint uses existing audit records for the selected active VM
and its credential IDs. It requires vm-assets:read, vm-credentials:read,
administration:audit-read; no permission is granted automatically. It returns
at most 100 latest recorded events: set, rotation, reveal attempt, successful
reveal, denial and decryption failure. It returns current credential label,
actor display name, time and event, not raw audit details or secrets.
It is not SSH/login monitoring and does not invent unrecorded events.

No schema migration is required for this change.
