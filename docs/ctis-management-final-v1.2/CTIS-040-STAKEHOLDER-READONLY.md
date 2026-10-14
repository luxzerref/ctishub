# CTIS-040 — Stakeholder read-only implementation

## Implemented surface

- `GET /api/v1/stakeholders`: server-side paging, allowlisted sorting, and search across
  stakeholder name/code/legal name/PIC. Domain search is included only for callers with
  `stakeholder-ip:read`.
- `GET /api/v1/stakeholders/{id}`: opaque CUID detail with CSIRT fields withheld unless the
  caller also has `stakeholder-csirt:read`.
- `GET /api/v1/stakeholders/sectors`: authorized sector choices.
- `GET /api/v1/stakeholders/{id}/progress`: versioned workflow and milestone read view.
- `GET /api/v1/stakeholders/{id}/ndas`: NDA and approval metadata, protected by
  `stakeholder-nda:read`.
- `GET /api/v1/stakeholders/{id}/ip-assets`: IP/domain and whitelist metadata, protected by
  `stakeholder-ip:read`.
- `GET /api/v1/stakeholders/{id}/activities`: activity history, protected by
  `stakeholder-activity:read`.
- The list/detail pages use the Questboard Cosmic shell, server-backed filters and pagination,
  and explicit empty/loading/error states. There are no Stakeholder write APIs or UI actions.
- Every API independently verifies the server session and checks the active user,
  `sessionVersion`, and required permission against PostgreSQL. No permission is granted by
  this feature.
- NDA status and whitelist status are read-time derivations from effective/expiry and latest
  request dates. They do not cause approval or network/firewall actions.
- Demo records are explicitly synthetic and use reserved example domains/documentation IPs.
  The local demo seed creates 25 fictional stakeholders and related synthetic records.

## API contract versus Prisma schema

| API contract field / behavior | Prisma source | Read-only mapping/status |
|---|---|---|
| `id` (UUID) | `Stakeholder.id` (`String`, CUID) | Returned as opaque string; UUID requirement cannot be met without a schema/API-contract change. |
| `stakeholder_code`, `name` | `Stakeholder.code`, `Stakeholder.name` | Direct mapping. |
| `alias` | No alias field | Omitted; `legalName` is not treated as an alias. |
| `sector_id` (required UUID) | Nullable `Stakeholder.sectorId` (CUID) | Returned nullable as an opaque identifier; the related sector's actual ID/code/name is returned. |
| `submitted_at`, `implemented_at` | Additive `Stakeholder.submittedAt`, `Stakeholder.implementedAt` date fields | Returned when present; no dates are inferred from workflow events. |
| `internal_pic_id` | `Stakeholder.picName`; no PIC user relation/ID | Display name is returned; no user ID is invented. |
| `notes` / free-form description | `Stakeholder.notes` | Not returned because field-level visibility/classification policy is not approved. Detail UI uses a safe empty explanation. |
| workflow stage and milestones | Versioned workflow models and `StakeholderMilestone` | Returned as a read-only timeline; workflow/milestone demo data is explicitly marked. |
| NDA/approvals | Additive `StakeholderNda` and `StakeholderNdaApproval` | Metadata only, separately permission-gated; no document content or approval mutation. |
| IP/domain/whitelist | Additive `StakeholderIpAsset` and `StakeholderWhitelistRequest` | Metadata only, separately permission-gated; no firewall integration/action. |
| CSIRT and activity history | Additive `StakeholderCsirt` and `StakeholderActivity` | Read-only and separately permission-gated. |
| Stakeholder status | Existing string field `Stakeholder.status` | List uses `active`, `expired`, `in_progress`, `queued`, and `interested`; `interested` is excluded from the four summary cards. No status enum or SOP is asserted. |

These mappings do not change `API_CONTRACT.yaml`. CUID/UUID and nullable-sector differences remain
open contract gaps. Field-level policy for notes and production status semantics also remains
unresolved.

## Query behavior

- Defaults: `page=1`, `page_size=20`, `sort=name`, `order=asc`; maximum page size is 100.
- Supported sort fields: `name`, `code`, `status`, `created_at`, `updated_at`; ID is the stable
  tie-breaker.
- Supported filters: `sector_id`, `stakeholder_status`, `implementation_stage_id`, and
  `nda_status`. NDA filtering requires `stakeholder-nda:read`; domain search only includes
  domain records for callers with `stakeholder-ip:read`.
- Search is case-insensitive, limited to 160 characters, and checks only fields the caller may
  read. Contact details, NDA, IP, CSIRT, and activity subresources do not rely on client-side
  permission checks.
- Unknown/invalid parameters return a structured `400` response. A missing sector remains
  visible when no sector filter is selected.

## Migration and data safety

- `20261014041512_stakeholder_detail_demo` is additive: it adds optional profile metadata and
  new NDA, approval, IP, whitelist, CSIRT, and activity tables.
- The migration has been applied only to the separately guarded `ctis_management_test` database
  for integration validation. It has not been applied to `ctis_management_dev`.
- No seed, grant, bootstrap, migration, or data write was run against the development database.
- Demo seeding is a separate, explicitly confirmed local operator action and is not executed by
  the application or tests on the development database.
