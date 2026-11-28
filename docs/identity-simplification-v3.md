# Master Data & Identity Simplification V3

## Phase 1: compatible application changes

Stakeholder and VM forms no longer require manually entered identity codes.
For new records without an explicit legacy code, the server generates one
opaque ID and mirrors it into the required legacy column. Existing IDs and
codes remain unchanged. Older API clients still accept explicit codes.

New stakeholder import templates omit the stakeholder code and support
parent_stakeholder_id. Existing code-based imports remain accepted. Bulk
update exports use stakeholder_id and version; old code columns remain
accepted and checked when present.

Reference options can be created by name alone, with the ID mirrored into
the legacy column. Old import references are available on demand. Existing
fixed taxonomy protections remain. Sector codes and activity import source
codes are unchanged.

No database migration is needed for this phase.

## Remaining work

- Inventory actual QA data, unmapped classifications and external inventory
  identifiers before changing the schema.
- Add and backfill foreign keys for organization type, activity type, VM
  classifications, Pembina Sektor and Labeling CTIS, preserving existing IDs.
- Move read/write paths, dashboard, Excel/CSV and Hermes to ID-based
  relationships; support label-based import with ambiguity checks.
- Preserve the optional supervisor/label relationship and enforce valid pairs.
- Retain source keys where needed to prevent repeated imports.
- Remove obsolete columns only after QA reconciliation and integration tests.

Phase 1 does not remove database columns, change fixed taxonomy, or change
VM/activity import contracts. Security roles, permissions, states and audit
actions are unchanged.
