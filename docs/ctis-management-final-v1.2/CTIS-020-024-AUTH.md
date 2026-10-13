# CTIS-020–024 Authentication and Security Foundation

## Implemented

- Auth.js Credentials sign-in and sign-out endpoints with encrypted JWT sessions and an
  eight-hour maximum lifetime.
- Password verification accepts Argon2id hashes only. The configured hash parameters are
  Argon2id, 64 MiB memory, three iterations, one lane, and a 32-byte digest.
- Credentials authentication denies missing hashes, inactive users, invalid credentials, and
  stale/inactive sessions. There is no public signup endpoint.
- Authorization re-reads the active user, session version, active roles, and permission
  assignments from PostgreSQL for every protected server operation. Missing permission is
  denied by default; permissions are not copied into the JWT.
- Auth login attempts are persisted in PostgreSQL, keyed by an HMAC of normalized email. The
  configured policy is eight failures per 15 minutes, followed by a 15-minute block.
- Successful login, rejected login, rate limiting, and logout are written to `audit_logs`
  without passwords, raw email values, tokens, or request headers.
- Auth.js supplies the CSRF token handling and cookie defaults. The session uses HTTP-only,
  same-site cookies; production cookies are secure-only. Global response headers include
  frame/content-type/referrer/permissions protections and production HSTS.

## Required runtime configuration

- `NEXTAUTH_SECRET`: high-entropy Auth.js encryption/signing secret.
- `NEXTAUTH_URL`: canonical private HTTPS URL for the deployment.
- `AUTH_RATE_LIMIT_SECRET`: independent secret of at least 32 bytes for HMAC identifiers.
- `DATABASE_URL`: server-only PostgreSQL connection string.

Values must be supplied through the deployment secret manager/environment; this document
intentionally contains no values. Authentication fails closed if the rate-limit key is absent.

## Provisioning and open decisions

- Public registration and default credentials are intentionally absent.
- No business roles or final permission grants are seeded. CTIS-003/SEC-001 approval is needed
  before assigning operational permissions. Until then, authorization returns 403 by default.
- The local first-administrator bootstrap command is `npm run admin:bootstrap`. Run it only
  from an authorized operator's interactive terminal. It loads the local Next.js environment,
  rejects production/test mode, and only connects to `ctis_management_dev` on loopback. It
  requires an explicit `BOOTSTRAP` confirmation and prompts for the email, full name, and
  password; password input is hidden, confirmed, and must be at least 12 characters. Never pass
  a password as a command-line argument.
- If bootstrap fails, the CLI emits a structured diagnostic containing only the operation
  stage, internal error name, and Prisma error code when available. It does not print database
  error messages, connection details, passwords, or password hashes.
- Bootstrap creates an Argon2id password hash and assigns only the reserved
  `system:administrator` role. That role receives no business permissions and does not bypass
  server-side authorization. Re-running for an existing email makes no changes. Existing or
  non-empty uses of the reserved role cause the CLI to stop for operator review.
- The first administrator can authenticate after bootstrap, but cannot access protected
  application pages until approved permission records and role grants are provisioned. No
  permission is created or assigned by bootstrap. This remains a production-readiness blocker:
  CTIS-003/SEC-001 must approve the initial access matrix and a separately reviewed operator
  grant procedure before the account can administer or use business modules.
- For local dashboard testing only, `npm run admin:grant-dashboard` previews and can grant the
  single `dashboard:read` permission defined by `/dashboard` navigation metadata. It is
  restricted to local `ctis_management_dev`, requires an interactive operator reference and
  exact confirmation, creates the permission registry row only if absent, and writes the role
  grant plus audit event in one transaction. Repeating an existing grant is a no-op. It does
  not grant any other permission and is not an approved production access-provisioning process.
- For local Stakeholder read-only testing only, `npm run admin:grant-stakeholders` follows the
  same local-database, interactive operator-reference, and exact-confirmation safeguards. It
  grants only `stakeholders:read`, leaves existing permissions such as `dashboard:read`
  unchanged, and writes the grant plus audit event in one transaction. Repeating an existing
  grant is a no-op. It grants no create, update, or delete permission and is not an approved
  production access-provisioning process.
- Rate limiting is per normalized account identifier. Network-level source-IP limits require a
  trusted reverse-proxy policy and should be added there rather than trusting arbitrary
  `X-Forwarded-For` headers.
- Expired login-attempt row retention/cleanup needs an operational retention policy.

## Database migration

The additive `auth_login_attempts` table is in
`prisma/migrations/20261013072025_ctis_024_auth_login_attempts/migration.sql`. It has no
foreign keys to user data and can store only HMAC identifiers, counters, and timestamps. It
was confirmed applied to the development database by a read-only `prisma migrate status`
check on 2026-10-13. No migration was run during this finalization task. Future migrations
must still be deployed through the reviewed migration process.

## Not claimed complete

The existence of authentication code, passing tests, or a successful build does not constitute
production security approval. OIDC/IdP selection, final roles/permissions, bootstrap ownership,
proxy trust, deployment secret provisioning, and security review remain operational gates.
