# CTIS Hub Copilot Instructions

Follow `AGENTS.md` and the documents in `docs/ctis-management-final-v1.2/` as the project source of truth. The first implementation ticket is `CTIS-DEV-001` in `FIRST_CODING_TASK.md`; do not expand its scope.

Use Next.js App Router, strict TypeScript, Tailwind, PostgreSQL, and Prisma in a modular-monolith structure. Keep APIs under `/api/v1`, use `snake_case` JSON, validate server-side, and enforce authorization server-side. Never use the client as a permission boundary.

Do not create or guess CTIS SOP stages, access matrices, financial approval flows, official number formats, data classifications, or production configuration. Progress must remain a configurable, versioned workflow. Live OpenCTI, MISP, Telegram, Discord, and Grafana connectors must be disabled until approvals exist. Do not use paid APIs.

Never add secrets, tokens, real internal IP/CIDR, NDA files, financial data, personal data, private URLs, or credentials to code, tests, logs, `.env.example`, or browser-visible variables. Use synthetic fixtures only. Do not add auth bypasses or `NEXT_PUBLIC_*` secrets.

Preserve and migrate the QUESTBOARD Cosmic reference rather than redesigning it: dark soft-pastel cosmic colors, subtle pixel-grid background, sidebar, cards, dense accessible tables, charts, and responsive mobile drawer. Keep content data-first and accessible. `Stakeholder` must be the direct `/stakeholders` sidebar link; it has no submenu. The stakeholder detail page uses tabs, including one combined `Aset IP & Whitelist` tab/table. Integration Hub belongs under Administration.

For CTIS-DEV-001, create only the bootstrap/toolchain, safe DEMO landing or login-entry placeholder, CSS tokens/pixel grid, local-only DB Compose, Prisma baseline without business enums, minimal non-sensitive `/api/health`, env/git-ignore configuration, a relevant unit test, and documented scripts. Do not build business modules, schemas, menus, real login, Grafana, or external integration.

Keep edits minimal, preserve all documents and design references, and add tests for changed behavior. Before proposing completion, run lint, typecheck, tests, and build when the project is bootstrapped; otherwise state `NOT RUN` and why.
