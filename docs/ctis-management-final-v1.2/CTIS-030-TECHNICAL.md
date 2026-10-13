# CTIS-030 Technical Notes

## Scope

This implementation establishes the CTIS core database foundation only. It excludes business-specific workflow rules, authentication code, and role enforcement logic. The schema is intentionally generic and ready for later feature-specific extensions.

## Prisma foundation

- Prisma schema: `prisma/schema.prisma`
- Prisma client singleton: `src/lib/prisma.ts`
- Primary domain areas covered: users, roles, permissions, sectors, stakeholders, milestones, workflow definitions, workflow versions, workflow stages, workflow transitions, stakeholder workflow instances, stakeholder workflow events, and audit logs.

## Design decisions

- PostgreSQL is used as the existing local database target (`127.0.0.1:5432`, database `ctis_management_dev`).
- All timestamps use PostgreSQL `timestamptz` for stable timezone handling.
- Status fields are stored as free-form strings so the schema does not hardcode business SOP stages before governance review.
- Foreign-key relations use cascade deletion for direct ownership links, while nullable references remain available for partial, non-authoritative records.

## Migration workflow

1. Validate Prisma schema locally.
2. Generate the initial migration with `npx prisma migrate dev --name ctis_core_foundation`.
3. Confirm the resulting migration files under `prisma/migrations/` before proceeding to application code.
4. Keep the database scope limited to the current CTIS development database and avoid destructive operations.

## Risk and blocker notes

- This is foundation-only and intentionally does not implement business SOP or authorization logic.
- Feature-specific workflow tables and approval rules remain pending future tickets.
- Authentication and RBAC remain out of scope for this ticket.
