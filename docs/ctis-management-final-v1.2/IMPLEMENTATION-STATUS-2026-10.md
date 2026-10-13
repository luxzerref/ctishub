# CTIS V1.2 implementation checkpoint — 13 October 2026

This checkpoint records the safe capabilities implemented against the current Prisma schema. It
does not imply business sign-off, complete V1 acceptance, or production readiness.

## Stakeholder and workflow

- The Stakeholder list and detail remain read-only and server-authorized by `stakeholders:read`.
- List search, sector filter, sorting, and pagination use fields available in the current schema.
- Detail has URL-addressable tabs for Profile, Progress, NDA & Persuratan, Aset IP & Whitelist,
  Feeds, CSIRT, Kegiatan, and Riwayat. Workflow progress is read-only and its labels come from
  versioned database records; private event details are not returned.
- Dashboard workflow summaries read published, versioned workflow data. Labels are not hardcoded.
- Workflow transitions and official progress semantics remain disabled until SOP-001 and the
  access matrix are approved.
- Create, update, archive/restore, import, and export are not enabled. The current Stakeholder
  model has no archive timestamp or submission/implementation dates, and no approved action
  permission matrix is available.

## Dashboard

- `GET /api/v1/dashboard/summary` requires `dashboard:read`. It queries Stakeholder aggregates
  only when the same current user also passes the database-backed `stakeholders:read` check.
- Available metrics are database-backed counts by Stakeholder, sector, and published workflow
  version. Workflow summaries are shown separately by version; counts across workflow versions
  are not added together.
- Unsupported implementation-year, NDA, IP/whitelist, CSIRT, activity, and infrastructure
  metrics are explicitly reported as unavailable instead of displaying preview fixtures.
- The current schema has no implementation-date field, so the implementation-year filter is
  rejected with a validation error rather than silently ignored.
- A dashboard-only user receives no Stakeholder aggregates unless the separate, current
  `stakeholders:read` permission check also succeeds.

## Synthetic demo data

Run `npm run db:seed:demo` only after an operator has separately provisioned and migrated a
dedicated local `ctis_management_demo` database. The CLI refuses test/production mode, non-loopback
hosts, any other database name, and non-interactive execution. It previews its contents and
requires the exact interactive confirmation `SEED CTIS DEMO DATA`.

The repeatable seed creates 25 fictional Stakeholders, five synthetic sectors, and one explicitly
DEMO-only versioned workflow with synthetic stages. Stable DEMO-prefixed identifiers are used;
existing records are never updated. A collision aborts the entire transaction. It creates no
users, roles, permissions, NDA, CSIRT, IP asset, or whitelist records. Seed behavior is tested
only in `ctis_management_test`; it was not run against any development/demo database.

## Blocked domain capabilities

NDA/correspondence/document storage, IP assets and whitelist request history, and CSIRT records
are not represented by the current Prisma schema. Their implementation requires an additive
schema/migration review, approved classification and access rules, document-storage policy, and
domain-specific API acceptance. The read-only progress API is a provisional extension not yet
listed in `API_CONTRACT.yaml`; it must be ratified before production use. The seed therefore does
not claim to provide the related PRD demo records.

No permission was granted, no development database was migrated or seeded, and no operational
Stakeholder, NDA, IP, or CSIRT data was created.
