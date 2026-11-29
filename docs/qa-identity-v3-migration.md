# V3 QA migration runbook

Run only on the isolated QA host. This is a compatibility migration; no Hermes
client changes, destructive cleanup, main branch update or production deployment.
The seven new foreign keys are synchronized from legacy aliases by database triggers.
Retired aliases are preserved; the ID-only application contract and physical
removal of legacy columns are separate work.

From the existing review worktree:

```sh
cd ~/ctishub-v3-review
npm run typecheck && npm test
npm run qa:identity-v3 -- check
```

The script reads the existing QA environment without copying secrets, verifies
the actual database/user/schema/address, compares applied migration checksums,
and allows exactly the V3 pending migration. It rejects unexpected pre-existing
managed classifications.
It reports only counts. Review any unmapped legacy values before proceeding.

During an approved maintenance window, stop the QA application and other QA
writers. Keep the review checkout, old application build, and restorable backup.
Confirm PostgreSQL client utilities (pg_dump, pg_restore, psql) are installed.

```sh
systemctl --user stop ctis-masterdata-qa
npm run qa:identity-v3 -- apply
```

Confirm with `MIGRATE ctis_management_qa V3`. The script creates a restricted
custom-format backup outside the checkout and checks its archive listing.
It runs the SQL once within a rollback-only rehearsal, verifies all seven alias
mappings and parent/child assignments, then uses Prisma migrate deploy.
It checks migration history, relationships and operational row counts afterward.
Archive listing is not a full restore test. If a confirmed restore is required,
restore the backup in a separately provisioned isolated database before apply.
The script does not start a service or change its working directory.

If any check fails, stop and inspect. Do not run db push, migrate reset or
unconditionally restore a database. Once migration succeeds, build V3 using
the existing QA application configuration and perform functional smoke tests.
Confirm systemd WorkingDirectory/ExecStart first; do not overwrite production.
Before allowing new V3 writes, a code-only rollback to the old QA application
can be considered with the additive columns retained; after new classifications
have been stored, the old application may not understand them. Restore only
after an explicit data-loss review and approval, since restoring discards changes
made since the backup.
