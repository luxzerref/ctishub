# CTIS Hub

Bootstrap repository for the CTIS Management System. This repository is an internal-only
application foundation; it contains no production data or business-domain implementation.

## Prerequisites

- Node.js 22.12 or newer
- npm 10 or newer
- Docker Engine with Docker Compose v2 (for local PostgreSQL)

## Local setup

1. Copy the example environment file: `cp .env.example .env`.
2. Install pinned dependencies: `npm ci`.
3. Start the local-only database: `docker compose up -d db`.
4. Confirm database health: `docker compose ps`.
5. Start the app: `npm run dev`.
6. Open `http://localhost:3000` and `http://localhost:3000/api/health`.

The Compose port binds to `127.0.0.1:5433` only. Placeholder credentials are strictly for a
local development database and must never be used outside it.

## Verification

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

## Scope

This is CTIS-DEV-001 only. Do not add real CTIS data, authentication bypasses, workflow stages,
business-domain schemas, live Grafana access, or external integrations at this stage. See
`AGENTS.md` and `docs/ctis-management-final-v1.2/FIRST_CODING_TASK.md`.
