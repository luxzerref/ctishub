# JUSTCTIS Design System V3 — Retro Pastel Workspace

Status: Foundation + shared components, first operational rollout.
Legacy modules are not yet fully migrated.

## Visual references and existing foundation

- Dashboard Progress Implementasi: pastel category charts and KPI hierarchy.
- Stakeholder: list, row actions, status, profiles and form structure.
- Keep the brand, logo, pixel/retro identity, Chakra Petch (headings/KPI),
  Space Grotesk (body/UI) and DM Mono (technical values).
- Existing global CSS contains approximately 4,580 lines before V3. Multiple
  theme and domain overrides coexist. Do not remove broad ranges or replace
  globals.css in one pass; measure visual regressions per module.
- Existing appearance is Light, Dark or System; eight accents (Sage, Sky,
  Lavender, Rose, Peach, Mint, Teal, Indigo); three densities (Ringkas,
  Normal, Lapang). Keep existing browser storage keys. Normal controls 42px;
  compact and comfortable use existing density tokens. User-selected menu
  accent does not change status semantics or action intent.
- Category colors remain editable via existing Master Data where supported.
  The nine master badge tones are independent of the menu accent.

## Source-of-truth structure

```
src/app/globals.css                     existing tokens + legacy compatibility
src/styles/tokens.css                   V3 token aliases, dimensions and spacing
src/styles/ctis-primitives.css          opt-in shared primitive styles
src/components/ui/ctis-actions.tsx      semantic action/link/icon action
src/components/ui/ctis-table-view.tsx   shared table/card toggle
src/components/ui/ctis-pagination.tsx   common pagination
src/components/ui/ctis-row-actions.tsx  common row action layout
src/components/ui/ctis-notice.tsx       semantic inline feedback
src/components/layout/section-hero.tsx  page heading
src/components/dashboard/              actual chart primitives
src/components/stakeholders/           current master badge primitive
src/components/admin/ui-style-guide.tsx live component catalogue
src/app/admin/ui-style-guide/           permission-gated catalogue route + layout
```

The foundation aliases existing theme variables rather than defining another
palette. Do not add per-module literal hex values for semantic buttons,
foreground/background or borders. For new shared components prefer these
tokens and compatible existing intent classes. Module-specific styling may
describe layout and domain-specific presentation, not duplicate color policy.

## Component contract

| Element | Standard |
| --- | --- |
| Button/link | CtisButton, CtisNavLink for pages, CtisActionLink for downloads; label + icon, visible focus, disabled/busy |
| Row action | CtisRowActions, CtisIconButton/CtisIconLink; accessible label, tooltip, 36px, 44px touch |
| Pagination | CtisPagination; bounded number controls, page owned by caller |
| Inline feedback | CtisNotice; success, warning, error, info with icon and text |
| Save/create/restore | save (green), no double submit |
| View/download | view (blue) |
| Edit | edit (lavender) |
| Import/upload | import (cyan) |
| Archive/deactivate | archive (amber), archive icon; explicitly not permanent deletion |
| Permanent delete | danger (rose/red), trash icon and explicit confirmation |
| Cancel/close | neutral |
| Form | ctis-form-panel/layout and CtisFormSection; label above control; required marker, help and inline error |
| Table | existing CtisTableView; one dataset for table/cards, search/filter/sort/paging where relevant |
| Status | preserve domain labels/meaning, not menu accent; text accompanies color |
| Dashboard | existing DashboardPastelPanelHeading, DashboardPastelBar; real aggregate counts |
| Modal/notice | native dialog with accessible labels, Escape, focus and explicit result |
| States | existing LoadingState, EmptyState and ErrorState; do not fake data |
| Responsive | wrap controls, horizontal scroll or opt-in cards, single-column mobile forms |

Existing status classes are demonstrated, not silently redefined in phase 1.
The guide is also a place to identify issues (e.g. weak contrast) before migrating
modules. Target WCAG AA text contrast, keyboard focus and touch target checks;
actual contrast and responsive behavior still require browser QA.

## Catalogue usage

The internal catalogue is no longer linked from the operational Administration menu.
For developer QA, open /admin/ui-style-guide directly. It requires
administration:read and administration:manage-roles. This reuses current RBAC
without adding a permission or granting any new access. All examples are
synthetic. Demonstration controls operate only in browser-local component
state; file selection does not read or upload contents; no module data APIs or
database writes. Use existing topbar appearance controls for the live preview.
The guide observes active root attributes, never modifies saved preferences.

## First operational rollout

Stakeholder, Kegiatan and VM lists now use the same row actions, pagination and
feedback. Archive uses an archive icon and amber intent, separate from permanent
deletion. The activity detail and Excel migration controls use shared actions.
No queries, mutation handlers, import checks, permissions or status mappings changed.
The catalogue uses the same components. Other module-specific styles remain for
subsequent incremental migration.

## Rollout after design approval

1. Review the catalogue across Light/Dark/System, eight accents, three
   densities; viewport widths 1440, 1024, 768 and 390 CSS px. Check keyboard
   navigation and contrast, including loading and disabled state.
2. Migrate shared primitives first (inputs/selects, field validation, status
   chips, dialog/confirmation, panel header, table controls/paging).
3. Migrate modules incrementally: Stakeholder reference, Kegiatan/Kalender,
   Infrastructure, Documents, Administration/Excel, both dashboards,
   Finance/Reports when their actual features are available, then Login.
4. Retire old CSS rules only after visual and functional regression tests.
   Preserve API routes, field names, RBAC, queries, data, and business logic.
   Keep archive distinct from permanent deletion. No Hermes, Credential
   Vault, proxy, database schema or deployment architecture changes.

For each phase: npm run typecheck, npm test, npm run build, deploy QA and
perform real browser UAT. Use a review checkout; do not promote directly to
a live service. A source-only test pass is not visual verification.
