# Contributing to CTIS Hub

## Scope and ownership

- Work on one approved ticket per branch, using the pattern `feature/CTIS-xxx-summary`.
- The architect/integrator owns Prisma migrations, API contracts, RBAC policy, navigation registry,
  and global design tokens. Obtain review before changing them.
- Use only synthetic fixtures. Never commit secrets or internal CTIS data.

## Before handoff

Run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`. Report the actual
output, or state `NOT RUN` and why. Preserve source documents under `docs/` and
`design-reference/`.

## Review checklist

- No hardcoded SOP workflow or authorization policy.
- No client-visible secret, bypass, or sensitive data leak.
- UI remains consistent with the Cosmic Pixel design system and accessibility requirements.
- Added behavior has an appropriate test.
