# QA: Optional activity planning details

Only title, activity type, start and status are required. End, PIC and method
may be NULL. The migration relaxes three NOT NULL constraints without rewriting
existing records. Web forms, activity lists/details, calendar, dashboard and
spreadsheet import handle missing details. The legacy Hermes read adapter accepts
nullable ends; no Hermes feature rollout or permission changes. Older external
clients that assume a non-null end require verification before production use.

## Precheck (service remains running)
```sh
cd ~/ctishub-v3-review
git fetch origin feat/masterdata-identity-v3-review
git switch --detach FETCH_HEAD
npx prisma generate
npm run typecheck && npm test
npm run qa:activity-optional -- check
```

## Apply only during approved QA maintenance
Stop other writers and the QA service. Back up using the guarded script:
```sh
systemctl --user stop ctis-masterdata-qa
cd ~/ctishub-v3-review
npm run qa:activity-optional -- apply
```
Confirm `MIGRATE ctis_management_qa ACTIVITY OPTIONAL`. The script checks migration
history, database identity, FK/alias reconciliation, backs up, rehearses SQL and
a NULL update with rollback, then applies the exact pending migration. Verify
MIGRATION PASS before updating and building the QA application to the same
commit. Restart only after successful build. Backup archive listing is not a
full restore test. Old clients/builds may not read new NULL rows correctly; do
not revert to them blindly after new records have been saved.
