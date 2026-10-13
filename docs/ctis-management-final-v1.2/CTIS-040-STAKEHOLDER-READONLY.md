# CTIS-040 — Stakeholder read-only implementation

## Implemented surface

- `GET /api/v1/stakeholders`: server-side paging, search, sector filtering, and allowlisted sort.
- `GET /api/v1/stakeholders/{id}`: read-only detail by opaque Prisma CUID.
- `GET /api/v1/stakeholders/sectors`: authorized sector choices for the list filter.
- The list and detail pages require `stakeholders:read`; the API independently checks the
  authenticated server session, current user active state, session version, and database
  permission for every request.
- For this local read-only phase, `stakeholders:read` is treated as global read access to the
  stakeholder dataset, as explicitly approved for this task. The schema has no user/stakeholder
  assignment model. This is not row-level authorization and must be revisited before scoped
  access or broader deployment.
- Contact fields and free-form notes are intentionally omitted from the API projection; no
  field-specific permission or classification decision exists to authorize their disclosure.

## API contract versus Prisma schema

| API contract field / behavior | Prisma source | Read-only mapping/status |
|---|---|---|
| `id` (UUID) | `Stakeholder.id` (`String`, CUID) | Returned as opaque string; UUID requirement cannot be met without schema/API contract change. |
| `stakeholder_code` | `Stakeholder.code` | Direct mapping. |
| `name` | `Stakeholder.name` | Direct mapping. |
| `alias` | No alias field | Omitted; `legalName` is not treated as an alias. |
| `sector_id` (required UUID) | `Stakeholder.sectorId` (nullable CUID) | Returned as nullable opaque string; sector relation includes its actual `id`, `code`, and `name`. |
| `submitted_at` | No corresponding field | Omitted. |
| `implemented_at` | No corresponding field | Omitted; no dates inferred from workflow events. |
| `internal_pic_id` | No direct stakeholder PIC field | Omitted; creator is not assumed to be PIC. |
| `notes` | `Stakeholder.notes` | Omitted from read API because no field-level permission/classification policy is defined. |
| `current_stage_id`, `workflow_version_id`, `workflow_row_version` | Workflow instance and stage models exist, but no agreed active-instance semantics or row version | Omitted; stage filters are rejected rather than guessed. |
| Search by name/code | `name`, `code`, `legalName` | Case-insensitive search on available fields. |
| Sector filter | Nullable `sectorId` relation | Supported with `sector_id`; unassigned stakeholders remain in unfiltered results. |
| Sort allowlist | `name`, `code`, `status`, `createdAt`, `updatedAt` | Supported using actual fields. `submitted_at` and `implemented_at` cannot be sorted. |
| Implementation year / PIC / NDA / whitelist / progress filters | No supported direct columns or approved query semantics | Not implemented; unsupported query parameters return `400`. |

These differences are intentionally reported and do not change the OpenAPI contract or database
schema. The list response preserves `page`, `page_size`, `total`; returned field identifiers
retain their opaque database values instead of claiming UUID format.

## Query behavior

- Defaults: `page=1`, `page_size=20`, `sort=name`, `order=asc`.
- Maximum page size: 100.
- Supported sort: `name`, `code`, `status`, `created_at`, `updated_at`; `id` is a stable tie-break.
- Search is case-insensitive across name, code, and legal name, limited to 160 characters.
- `sector_id` accepts an opaque CUID-like identifier; null-sector records are not excluded unless
  a specific sector filter is used.
- Invalid and unsupported parameters return a structured `400` response.
- No writes, seed data, schema changes, migration, or business permission grants are part of this
  read-only ticket.
