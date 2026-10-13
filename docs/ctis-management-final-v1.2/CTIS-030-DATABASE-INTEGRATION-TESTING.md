# CTIS-030 PostgreSQL Integration Tests

The database integration suite exercises the Prisma schema against PostgreSQL. It is separate
from `npm test` and only accepts the dedicated `ctis_management_test` database.

## Safety requirements

- Create `ctis_management_test` separately from `ctis_management_dev`.
- Use a dedicated PostgreSQL test role and credentials, limited to the test database.
- Provide its connection URL through `CTIS_TEST_DATABASE_URL` in the shell or secret manager.
- Never set `CTIS_TEST_DATABASE_URL` to the development database URL.
- The test runner checks the configured database name and confirms `current_database()` before
  inserting synthetic test records.
- Each run uses a unique record namespace. Cleanup deletes only test records matching that
  namespace; it does not truncate tables or reset/drop the database.

## Prepare and run

Set `CTIS_TEST_DATABASE_URL` in the current shell without writing or printing credentials.
Then apply the checked-in migrations to the test database and run the integration suite:

```sh
DATABASE_URL="$CTIS_TEST_DATABASE_URL" npx prisma migrate deploy
npm run test:integration
```

The migration command above must only run after confirming that
`CTIS_TEST_DATABASE_URL` points to `ctis_management_test`. The test runner independently
rejects any other database name and rejects reuse of `DATABASE_URL`.

Run the existing unit suite separately with `npm test`.

## Coverage

- Foreign-key rejection and unique constraints
- User/Role/Permission join relations
- Stakeholder/Sector relation
- Generic workflow definition/version/stage/transition relations
- Stakeholder workflow instance and stage event relations
- AuditLog actor relation

All inserted records use synthetic names and identifiers. No SOP stages, business roles, or
real stakeholder data are included.
