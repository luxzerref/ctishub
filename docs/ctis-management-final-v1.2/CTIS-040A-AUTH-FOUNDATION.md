# CTIS-040A Authentication Database Foundation

## Scope

This change adds only the database fields needed to support the later Auth.js Credentials
implementation. It does not implement authentication, session issuance, account provisioning,
or authorization.

## User fields

- `passwordHash` (`String?`): stores an encoded password hash, never plaintext. It is nullable
  so existing users remain compatible and can be provisioned through a later approved flow.
  The authentication implementation must use Argon2id and validate stored hash parameters.
- `sessionVersion` (`Int`, default `0`): revocation epoch for invalidating previously issued
  Auth.js JWT sessions. Business requests must compare the token's version against the active
  user's current value in the database.
- `isActive` already exists and remains the server-side account activation control.

No role, permission, login-attempt, or account seed data is introduced. Permission checks must
continue to query current database grants rather than trusting JWT claims.

## Migration

`prisma/migrations/20261013070633_ctis_040a_auth_foundation/migration.sql` only adds nullable
`passwordHash` and non-null `sessionVersion` with a zero default to `users`. It does not
rewrite existing fields or remove data. The migration is intentionally not applied as part of
CTIS-040A; apply it only after review using the project's controlled migration process.

The migration is compatible with existing rows: hashes remain null and session versions start
at zero. Authentication must not treat a null hash as a valid credential.

## Security decisions carried into CTIS-040B

- Use Auth.js Credentials with encrypted JWT sessions and a maximum eight-hour lifetime.
- Resolve the current user on each protected server operation and reject inactive users or
  mismatched `sessionVersion` values.
- Load permissions from the database at authorization time; JWT permission claims are not an
  authorization source.
- Keep public signup disabled. Do not create default administrators or credentials.
- Keep secrets out of source control and browser-visible configuration.
