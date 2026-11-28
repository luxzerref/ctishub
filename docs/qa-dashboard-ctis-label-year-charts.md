# QA — Dashboard Progress Implementasi: Labeling CTIS and implementation year

## Scope
Adds two new read-only charts to `/dashboard` (progress view), without
changing `/dashboard/internal`, the old IIV/SKT sector graphs, or any data.
No database migration or new role is required.

1. **Stakeholder berdasarkan Labeling CTIS**: counts by the `ctis_label_code`
   already saved on stakeholder records. Labels can exist when Pembina Sektor
   is NULL. This chart does not guess or derive labels from Pembina/SKT.
2. **Tahun mulai implementasi**: counts by `implemented_at` UTC **year**
   (not `submitted_at`, `created_at`, or the day/month). Values saved as
   `YYYY` and `YYYY-MM-DD` join the same year's bucket.
   A NULL implementation date is kept in the API as an unassigned bucket, not
   silently assigned to a calendar year.

Both aggregate from the same non-archived stakeholder filter as the existing
status and sector charts. Status checkboxes change the displayed bar counts
but **not** API totals. The Sector dropdown still scopes the API query.
Label categories with zero counts are controlled by `Tampilkan nilai 0`;
unassigned labels are controlled by `Tampilkan belum ditetapkan`. Missing
year values are reported separately when unassigned is enabled, never shown
as a fabricated calendar year.

## Security and query design
- Both aggregates come from the existing `GET /api/v1/dashboard/summary`
  endpoint. Requires `dashboard:read` and `stakeholders:read` for stakeholder
  breakdowns; without stakeholder permission the endpoint retains
  `stakeholders: null` and shows the access note.
- Uses Prisma `groupBy` on `ctisLabelCode + status` and
  `implementedAt + status` in the same repeatable-read transaction as other
  stakeholder counts. The response contains aggregates, **not** names or
  private stakeholder profile data.
- API keys: `stakeholders.by_ctis_label` and
  `stakeholders.by_implementation_year`, each with per-status counts.
- Server verifies both series sum to the same stakeholder total before
  returning data. Historical date precision remains untouched.

## QA validation (after backup policy / when schema is already migrated)
```bash
cd ~/ctishub-masterdata-qa
git status --short
git pull --ff-only origin feat/stakeholder-profile-v2
npm run typecheck && npm test && npm run build
systemctl --user restart ctis-masterdata-qa
```

Manual checks:
- With D34 and blank Pembina but a valid Labeling CTIS, the stakeholder is
  counted by its **label** (not Pembina).
- Add a stakeholder with `implemented_at = 2023` and another with
  `implemented_at = 2023-09-27`; both count under 2023.
- Stakeholders with no `implemented_at` have no year bar. Toggle
  `Tampilkan belum ditetapkan` to see the missing count.
- Change Status checkboxes and Sector dropdown; both new charts follow
  exactly the same selected scope as other progress visualizations.
- Enable `Tampilkan nilai 0`; zero-count Labeling CTIS categories appear
  without affecting totals.
- Dashboard Internal unchanged; a user with only `dashboard:read` does not
  receive protected stakeholder charts.
- Observe responsive layout at narrow and wide viewport sizes.
