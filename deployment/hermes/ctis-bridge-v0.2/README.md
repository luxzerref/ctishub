# CTIS Bridge v0.2 package

This native Hermes plugin serves CTIS data directly from Telegram update handlers. It does not call the LLM, accepts only private-chat updates authorized by Hermes' native Telegram allowlist, requires a linked CTIS account for data reads, and makes HTTPS requests with the configured internal CA. CRUD callbacks are not implemented.

## Hermes runtime compatibility

The plugin uses Hermes' native `register_telegram_handler(factory)` alias, which remains a back-compat alias for `register_platform_handler("telegram", factory)`. Hermes supplies the native Telegram `Application` to the factory; v0.2 registers scoped `CommandHandler` and `CallbackQueryHandler` instances so the plugin does not consume unrelated core button updates. Both `/ctis` and callback handlers require a private chat and consult the native adapter's `_is_callback_user_authorized` check; if that hook is unavailable or errors, the plugin denies the update. CTIS data requests still require a freshly signed native update assertion and an active account link with the required permission.

Callback data is checked against Telegram's 64-byte limit before button creation. The VM pagination cursor is URL-safe-base64 encoded and its button is omitted when the complete callback payload cannot fit. The old v0.1 `ctis:v1:ping:` callback remains recognized only to report that its diagnostic session expired; its nonce is never validated or sent to CTIS, and it triggers no API request.

## Existing contract used

Base path: `/api/v1/integrations/hermes/v1`

| Purpose | Request |
|---|---|
| Connection state | `GET /account-links/status` |
| Complete account link | `POST /account-links/complete` with signed native message assertion |
| Create challenge (browser session) | `POST /account-links/challenges` |
| List linked accounts / pending approval (browser session) | `GET /account-links` |
| Approve or revoke link (browser session) | `POST /account-links/{id}/approve`, `DELETE /account-links/{id}` |
| Dashboard | `GET /dashboard/summary` |
| Stakeholders | `GET /stakeholders?page=&page_size=`, `GET /stakeholders/{id}` |
| Activities | `GET /activities?page=&page_size=`, `GET /activities/upcoming`, `GET /activities/{id}` |
| VM metadata | `GET /vm-assets?limit=&cursor=`, `GET /vm-assets/{id}` |

The API responses use `{ "data": ... }`; list resources keep their existing pagination metadata. VM display is allowlisted again in the plugin and never includes hostnames, IP addresses, usernames, notes, credentials, or secret fields. Activities do not display meeting URLs or location details.

Assertion contract: `EdDSA`/Ed25519, issuer `hermes-telegram-bridge-v02`, audience `ctis-hermes-gateway-v02`, unique `jti`, 60-second lifetime, native `update_id`/`message_id`, Telegram user/chat binding, message challenge, and callback data. Each HTTP request gets a newly signed assertion. The challenge command is `/ctis link <challenge>`; approval is never automatic.

## Controlled deployment with Termius

1. On the CTIS host, first run the demo-only read-only verifier and then provision the client only after the verifier confirms the database name and the Hermes foundation tables:

   ```sh
   npx tsx src/scripts/provision-hermes-client.ts --verify-demo
   npx tsx src/scripts/provision-hermes-client.ts --provision-demo
   npx tsx src/scripts/provision-hermes-client.ts --status-demo
   ```

   Provisioning creates/updates the unique client with a SHA-256 secret hash, exactly the five read/link scopes, and `isActive=false`. It refuses any database other than `ctis_management_demo`. Material is written only to `~/.config/ctis-hermes-v02/` with directory mode `0700` and file mode `0600`; values are never printed. The environment template leaves all activation/approval flags `false`.

2. Use Termius SFTP to transfer only `hermes-client-transfer.json` to the Hermes account as `~/ctis-hermes-v02-transfer.json`. Set its mode to `0600`. Do not transfer `credentials.json` or the CTIS proxy-attestation secret.

3. Copy this package to the Hermes account and run:

   ```sh
   chmod 700 install.sh rollback.sh
   ./install.sh
   ```

   Configuration creates the Ed25519 private key on Hermes under `~/.config/ctis-bridge/` (mode `0600`), copies the verified CA certificate there, stores the client secret in `config.json` (mode `0600`), and deletes the one-time transfer file after a successful secure read. The matching public key is saved separately as `telegram-ed25519-public.pem`. Do not copy the private key to CTIS.

4. Before replacing the already installed v0.1 plugin, inspect its callback behavior and the resulting backup/restore plan. Only then use `./install.sh --replace`. The installer preserves a timestamped backup and never restarts or enables the gateway.

5. Run Hermes' native validator and doctor as the `octi` account, review the exact installed source, then perform an operator-controlled gateway restart. No restart is done by this package. The plugin's registration is `register(ctx)` and its Telegram handlers are pattern-scoped using Hermes' native `register_telegram_handler` interface.

6. On CTIS, configure the matching **public** key (PEM with `\n` escaped on one line) as `HERMES_TELEGRAM_ASSERTION_PUBLIC_KEY`. Add the environment template to a reviewed `ctis-preview.service` drop-in. For Caddy, merge `Caddyfile.integration-snippet` into the existing reverse proxy and provide the same proxy-attestation value from a root-readable protected environment file. The proxy must remove any client-supplied `X-CTIS-Proxy-Attestation` header before setting its own value. The gateway ignores `X-Forwarded-Proto`; an HTTP request without the proxy attestation is rejected. Do not use `curl -k`, disable certificate verification, or add an HTTP fallback.

7. A product/security operator must separately establish the required policy, integration, and provenance evidence. Do not change the activation/approval flags to `true` to bypass a 503. The integration client stays inactive until the TLS, key match, account linking, RBAC, and approvals are verified.

## Linking and use

1. Sign in to CTIS as the intended user with `integrations:hermes:link`; open **Administrasi → Hermes Agent Telegram**.
2. Create a one-time challenge and send `/ctis link <challenge>` to the existing Telegram bot in a private chat.
3. Return to CTIS, refresh the page, inspect the pending link, and approve it explicitly. The plugin never uses a Telegram username.
4. `/ctis` checks link state and displays Dashboard, Stakeholder, Kegiatan, and VM metadata. Pagination and detail are callback-driven.

All CTIS identity data comes from Telegram's native `Update`; command text cannot supply the user ID. Group/channel updates and callback identities not bound to a private chat are rejected locally and at CTIS.

## Rotation and revocation

- **Client secret:** on CTIS run `npx tsx src/scripts/provision-hermes-client.ts --provision-demo --rotate`. This rotates the CSPRNG secret, replaces the database hash, resets the client to inactive, and refreshes the protected one-time transfer file. Transfer only that file, rerun Hermes configuration/install, and repeat all activation checks.
- **Signing key:** keep a protected backup only on the Hermes host if policy permits. To rotate, disable/revoke the CTIS client first, move the old private key and public key to a dated protected backup path, then rerun `configure.py` to generate a new Ed25519 pair. Update CTIS with the new public key before any reactivation.
- **Revoke:** run `npx tsx src/scripts/provision-hermes-client.ts --revoke-demo` on CTIS. This marks the client inactive and removes the pending transfer file; it does not delete audit history or identity-link records.
- **Rollback:** run `./rollback.sh /home/octi/.hermes/plugins/ctis-bridge.backup-TIMESTAMP` on Hermes. It preserves the currently installed package under a timestamped name and restores the selected backup. Restart only after reviewing service state.

## Test scope and deployment gates

`python3 -m unittest discover -s tests` tests signing claims, private-chat binding, sensitive-field filtering, and HTTP-origin rejection with local synthetic updates. It does not prove that this package works in the installed Hermes gateway. Validate with `hermes plugins doctor` and a controlled Telegram test account before approval.

**GO only when:** the demo database identity is confirmed; the client is inactive with the exact scopes; the Hermes key pair matches; Hermes native plugin validation succeeds; Caddy TLS and the stripped/replaced proxy-attestation header are verified; challenge + manual approval succeeds; the linked user's CTIS permissions allow reads; all read surfaces work; VM data excludes usernames/credentials; replay and denied identity tests pass; and policy/integration/provenance approvals are documented.

**NO-GO:** missing operator approval, unverified provenance, CA/key mismatch, non-private chat, inactive/unlinked client, read permission failure, proxy-attestation failure, or any attempt to enable mutation scopes. Mutation draft create/confirm/cancel endpoints remain HTTP 503.
