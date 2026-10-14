# CTIS V1.2 implementation checkpoint — 14 October 2026

This checkpoint records the implementation that can be exercised against the current schema.
It does not imply business sign-off, complete V1 acceptance, or production readiness.

## Stakeholder

- The existing list/detail UI and read APIs remain in place. List filtering, sorting,
  pagination, and sector summaries use PostgreSQL.
- Create and edit APIs validate fields server-side, check duplicate active names and unique
  codes, and write the Stakeholder mutation, AuditLog, and activity history in one transaction.
- Archive/restore uses the existing `archivedAt` field. Archived rows require
  `stakeholders:restore` for list visibility; archive and restore are separately authorized.
- Detail editing includes status, sector, PIC, dates, and notes. Status codes are limited to the
  established active, expired, in-progress, queued, and interested values.
- NDA metadata create/update is available behind distinct database permissions. NDA numbers
  remain operator-supplied; approval actions and private document storage are not implemented.
- IP asset metadata create/update is available behind distinct database permissions. IP/CIDR
  values are validated server-side. New assets create a pending whitelist request only; there
  is no approval action, firewall integration, or asset archive field in the current schema.
- Custom stakeholder milestones can be created/edited with audit history. They are not official
  SOP stages; workflow stage transitions remain disabled pending SOP-001.
- CSIRT remains read-only. CSV/XLSX import, export, and asset archival are not implemented.
- Mutating APIs require explicit permissions such as `stakeholders:create`,
  `stakeholders:update`, `stakeholders:archive`, `stakeholders:restore`,
  `stakeholder-progress:update`, `stakeholder-nda:create/update`, and
  `stakeholder-ip:create/update`. This work did not create users, grant permissions, or modify
  permission records.

## Dashboard

- `GET /api/v1/dashboard/summary` requires `dashboard:read`. Stakeholder aggregates require
  the same current user to pass the separate database-backed `stakeholders:read` check.
- Total, sector, status, and published versioned-workflow summaries come from PostgreSQL.
- Recent Stakeholder activity is queried only when `stakeholder-activity:read` also succeeds.
- Upcoming activities, VM inventory/status, implementation-year, and other unavailable
  metrics remain explicitly unavailable; no dummy operational counts are rendered.
- Official progress semantics remain blocked pending SOP-001.

## Other modules

- Documents/NDA register, Finance, Reports, and advanced Administration routes show an
  accessible Coming Soon state; they expose no fake business APIs.
- Activities/calendar and VM inventory require additive schema design. Repository governance
  requires architect/integrator review before schema or migration changes. A read-only
  architecture review identified activity cardinality and legacy activity-history semantics
  that need resolution; no schema or migration was changed in this work.
- VM password entry/reveal remains disabled. No credential encryption provider, HTTPS
  enforcement, or step-up authentication was added.

## Synthetic demo data and database safety

- The existing repeatable seed uses fictional data and has a dedicated target guard. It creates
  no privileged users and grants no permissions.
- The demo preview setup previously populated `ctis_management_demo`; this implementation
  did not rerun migration, seed, bootstrap, or grant commands.
- No development, test, demo, or production database was modified during this implementation.
- Integration tests require `CTIS_TEST_DATABASE_URL` and verify that the actual target is
  `ctis_management_test`. That environment variable was unavailable, so database integration
  tests were not run.
