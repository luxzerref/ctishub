# VM Inventory and Credential Vault

The VM inventory stores asset metadata only. It does not initiate SSH, remote commands,
or connections to the managed VMs.

`VmCredential` stores an AES-256-GCM encrypted password and a separately wrapped,
random per-credential data-encryption key (DEK). PostgreSQL contains ciphertext,
nonces, authentication tags, the wrapped DEK, and its key version; it never contains
the plaintext password or key-encryption key (KEK). The KEK is read from an owner-only
local key directory by `LocalFileKeyProvider`, outside PostgreSQL.

Credential set, rotation, and reveal are disabled unless
`CTIS_VM_CREDENTIALS_ENABLED=true` and the request is HTTPS. Behind a TLS-terminating
reverse proxy, `CTIS_TRUST_PROXY_TLS=true` is additionally required and the trusted
proxy must overwrite `X-Forwarded-Proto` with the actual transport protocol. Do not set
that option if application routes are directly reachable around the trusted proxy.
The feature remains disabled by default. The key provider additionally requires
`CTIS_VM_CREDENTIAL_KEY_DIR` and `CTIS_VM_CREDENTIAL_CURRENT_KEY_VERSION`; key files
are named `kek-v<version>.key`, contain exactly 32 random bytes, and must be owned by
the application OS user with directory/file permissions limited to that user.

Reveal requires both `vm-credentials:reveal` permission and the actor's current account
password in the reveal request for step-up authentication. Attempts, denials, and
successful reveals are audited without recording either password. Other asset and
credential operations use separate, default-deny permissions. Permission records are
not seeded or granted by this module.

The additive migration creates only `vm_assets` and `vm_credentials`; it does not alter
existing tables. Apply it only through the separately approved deployment process.
