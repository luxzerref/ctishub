# CTIS Hub — Agent Instructions

## Source of truth

- Read `docs/ctis-management-final-v1.2/PRD_FINAL.md`, `DECISIONS.md`, `ARCHITECTURE.md`, `FIRST_CODING_TASK.md`, and `UI_DESIGN_SYSTEM.md` before implementation. Consult the domain-specific documents and `API_CONTRACT.yaml` before changing that domain.
- The locked baseline is: configurable, versioned workflow (SOP-001 still pending); private internal VM deployment; and all listed modules in one V1 target.
- Do not edit or delete source PRD, architecture, decision, or design-reference material to accommodate implementation.
- If product policy, SOP, role/classification, finance approval, infrastructure access, or live-integration authorization is absent, keep the capability stubbed/disabled and record the blocker. Do not invent CTIS SOPs or permissions.

## Architecture and security

- Build a modular monolith: Next.js App Router, strict TypeScript, server-side route handlers/services, PostgreSQL, and Prisma. Keep domain code in `src/modules`; shared UI in `src/components`; shared infrastructure in `src/lib`.
- APIs use `/api/v1`, `snake_case`, structured errors, server-side pagination/filtering, and authorization at route and service layers. The UI is never an authorization boundary.
- Default-deny permissions, row scope, classification, audit logging, and redaction apply equally to lists, detail views, aggregates, search, export, downloads, and drill-downs.
- Never commit secrets, real stakeholder/IP/NDA/financial data, production exports, private keys, or credentials. Never expose secret values through browser code, logs, test fixtures, API errors, or documentation.
- Do not use paid APIs. External connectors remain disabled until the required approvals are present; use local synthetic data, adapter stubs, and contract tests in the meantime.
- Workflow stages must come from versioned workflow data. Do not hardcode screenshot stages or assume four stages. Financial ledger records are append-only; whitelist does not automate firewall changes.

## UX and design reference

- Migrate the existing QUESTBOARD Cosmic reference in `design-reference/questboard-cosmic-html`; do not redesign it from scratch or copy its demo data/behavior into production features.
- Preserve the dark soft-pastel cosmic palette, restrained pixel-grid shell background, sidebar/topbar, dense cards, accessible tables, charts, and responsive drawer/table behavior. Keep content panels data-first and readable; avoid pervasive neon/glow.
- Implement the CTIS information architecture exactly: `Stakeholder` is a direct link to `/stakeholders`, not a collapsible group; stakeholder detail uses tabs; `Aset IP & Whitelist` is one UI tab/table; Integration Hub lives under Administration.
- Accessibility is required: visible keyboard focus, semantic controls and labels, text with semantic status colors, loading/empty/error/no-permission states, and support for reduced motion.

## Change discipline

- Keep changes small and scoped to one ticket. Do not create speculative schemas, status enums, fake authentication bypasses, or production-like seeds.
- Obtain review from the architect/integrator before changing Prisma schema, migrations, global design tokens, auth/permission policy, or OpenAPI contracts.
- Use additive, reviewed migrations. Validate inputs at boundaries, use transactions for state/approval/ledger changes, and add tests appropriate to the change.
- Before handoff, run the relevant `lint`, `typecheck`, `test`, and `build` commands when available; report actual output or `NOT RUN` with the reason.

## CTIS-DEV-001 boundary

- For CTIS-DEV-001 only bootstrap the private repo/toolchain, safe demo landing/login-entry placeholder, theme tokens/pixel grid, local-only PostgreSQL Compose, Prisma baseline without business enums, non-sensitive `/api/health`, environment examples, tests, and local contributor documentation.
- Do not implement stakeholder, workflow, NDA, finance, whitelist, Grafana, live integrations, or real authentication in CTIS-DEV-001.
