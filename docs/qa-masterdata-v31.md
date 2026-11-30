# QA: Master Data V3.1 aliases and badge palette

V3.1 is additive. Stable IDs, technical codes, operational foreign keys and the
Hermes contract are unchanged by metadata edits. A per-record optional import
alias is stored separately. Case-insensitive aliases and historical codes/IDs
are reserved per category (including sector) for the lifetime of the master
record. Deleting an unused master record also deletes its alias history.
Inactive masters are not selectable in a new import. Ambiguous names or aliases
are rejected rather than silently assigned to a different record.
Colors use the existing nine-tone theme palette plus a default choice.

## Review
```sh
cd ~/ctishub-v3-review
git fetch origin feat/masterdata-identity-v3-review
git switch --detach FETCH_HEAD
npm ci
npx prisma generate
npm run typecheck && npm test
npm run qa:masterdata-v31 -- check
```
The read-only precheck verifies QA identity, applied migration checksums, the
exact pending migration, existing V3 relations and normalized alias/ID collisions.
Stop on any error.

## Migration
During an approved QA maintenance window, stop the service and all other writers.
```sh
systemctl --user stop ctis-masterdata-qa
cd ~/ctishub-v3-review
npm run qa:masterdata-v31 -- apply
```
Confirm with `MIGRATE ctis_management_qa V3.1`. The script backs up QA, checks
the archive listing, rehearses the exact SQL with rollback, checks alias history
and conflict protection in the rehearsal, deploys the migration and validates
foreign keys and counts. An archive listing is not a full restore test.
After MIGRATION PASS, update the original QA checkout to the identical review
commit, generate Prisma client, run tests and build, then start the service.
Test aliases old/new, duplicate refusal, default/custom colors, dashboard totals,
light/dark and audit history. Do not reset or restore without data-loss review.
No production deployment or Hermes changes.
