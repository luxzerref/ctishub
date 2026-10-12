# Epic 01 implementation status

This note records the implementation scope completed in this session. The PRD,
information architecture, design system, backlog, and task source files remain
unchanged.

## CTIS-013C — UI states: DONE

Added reusable loading, empty, and error state components. They use semantic
status announcements, avoid fabricated business data or network requests, and
support explicitly provided actions only. Scoped Cosmic styling includes
responsive layout and reduced-motion handling. Unit tests cover their rendered
semantics and optional actions.

## CTIS-014 — CI and security scanning: PARTIAL

`.github/workflows/ci.yml` runs ESLint, unit tests, the production build,
TypeScript typecheck, Gitleaks CLI, and `npm audit` on pushes to every branch,
pull requests targeting `main`, and manual dispatch. Quality commands fail the
job on a non-zero exit. Gitleaks runs against full repository history, and
findings fail the scan. The workflow downloads the official Gitleaks v8.30.1
Linux x64 release and verifies its SHA-256 against a pinned digest published in
the official GitHub release metadata. It uses the open-source CLI directly and
requires no GitHub token, license key, or paid service. Dependency scanning has
a documented threshold: **High or Critical findings fail the job**; all audit
findings remain in the npm output.

The existing dependency tree currently reports **8 High, 0 Critical** findings.
The dependency-scan job will continue to fail until these findings are
remediated under a separate approved dependency-remediation ticket. Reported
affected packages include `eslint-config-next`,
`@next/eslint-plugin-next`, `fast-glob`, `micromatch`, `braces`, `prisma`,
`@prisma/config`, and `deepmerge-ts`. The advisories identified directly by the
audit include:

- [GHSA-vfj7-8cjw-p6xm](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm):
  `braces` can exhaust the stack on deeply nested patterns (denial of service).
- [GHSA-ggr8-5vv4-36mx](https://github.com/advisories/GHSA-ggr8-5vv4-36mx):
  `deepmerge-ts` can exhaust the stack on recursive object graphs.

The affected paths include the ESLint/Next toolchain and Prisma configuration;
the `deepmerge-ts` finding also appears in the production dependency audit.
These findings do not prove that the application is exploitable, but they are
unresolved supply-chain risk and block a clean High-or-higher scan. npm's
suggested fixes involve major-version changes; no dependency version or lockfile
was changed. The hosted workflow was not run in this environment.

## CTIS-015 — Route structure and role-aware navigation: PARTIAL / BLOCKED

The existing eight-menu configuration and direct Stakeholder link are retained.
Each item now declares a typed `requiredPermission`; a pure filtering helper
accepts an explicit set of grants and has unit tests for selective and empty
grants. This is UI metadata/filtering only: no active user, role mapping, or
authorization is inferred, and hiding a menu is not access control.

Full completion remains blocked on CTIS-022 and its upstream authorization
inputs (including approved permission policy/role matrix). Server-side,
default-deny authorization and its tests are still required before claiming
that unauthorized routes or resources are protected. Menu permission keys are
capability identifiers for future wiring, not approved business policy.
