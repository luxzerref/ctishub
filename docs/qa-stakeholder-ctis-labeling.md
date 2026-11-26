# Labeling CTIS — hierarchical stakeholder classification (QA)

## Purpose
Labeling CTIS is a **single optional child value of Pembina Sektor**, independent
of `Sektor/SKT`, ownership type, and Industry Subsector. The label can later be
used in CTIS recaps and reporting without redefining the Perpres sector taxonomy.

| Pembina Sektor (stored) | Labeling CTIS (display → stored code) |
| --- | --- |
| D34 | K/L Pusat → `KL_PUSAT`; Pemerintah Daerah → `PEMDA`; Kesehatan → `KESEHATAN`; Pendidikan → `PENDIDIKAN`; Pertahanan → `PERTAHANAN` |
| D41 | Keuangan → `KEUANGAN` |
| D42 | ESDM → `ESDM` |
| D43 | Transportasi → `TRANSPORTASI`; TIK → `TIK` |
| D44 | Industri → `INDUSTRI` |
| INT (Internal Uker BSSN) | Internal Uker BSSN → `UKER_BSSN` |
| Not assigned (NULL) | Internasional → `INTERNASIONAL`; Lainnya → `LAINNYA` |

**Internasional and Lainnya have no invented parent Directorate**: Pembina
Sektor must be unset if either special label is selected. Labels are **not**
automatically inferred from organisation name, existing Sector/SKT, or a
Pembina code alone; historical records keep `NULL` until explicitly edited.

## User workflow
1. Stakeholder → Tambah/Edit → Pembina Sektor dropdown.
2. Labeling CTIS dropdown updates to valid child labels. Changing the parent
   clears the prior label in the form; it is never silently retained.
3. Save. The server revalidates the parent/child pair; database CHECK also
   enforces the hierarchy against direct updates.
4. Stakeholder detail shows Labeling CTIS and Pembina Sektor. The Stakeholder
   table has optional Labeling CTIS and Pembina Sektor columns under **Kolom**.
5. Import CSV/XLSX (CREATE-ONLY) additionally accepts optional `labeling_ctis`.
6. **Update Massal XLSX (UPDATE-ONLY)** exports a `labeling_ctis` column.
   Users can edit its code (see *Petunjuk* sheet). XLSX dropdown includes all
   13 labels; the server checks the effective pairing in **Pratinjau Update**.
   Invalid pairs block the entire batch. When changing Pembina for a
   previously labeled row, update the label too, or enter `__CLEAR__` to
   remove the old label. Blank cells retain existing values. Older exported
   XLSX without `labeling_ctis` still imports for unrelated edits.

## Migration safety
**QA only; do not run on production.** Architecture/integrator review, a
restorable QA database backup, and a migration approval are prerequisites.
New migration: `20261127060000_stakeholder_ctis_labeling` adds one nullable
TEXT column, a consistency CHECK and an index. It never rewrites stakeholder
data. The preexisting Pembina migrations
`20261127040000_stakeholder_sector_supervisor` and
`20261127053000_stakeholder_supervisor_internal_uker` are not changed.

The guarded script accepts **only** any unapplied subset of these three
known migrations in chronological order. It verifies the local QA host,
`ctis_management_qa` and `ctis_app_qa`, the operator's terminal, and the
operator's exact confirmation phrase.

```bash
cd ~/ctishub-masterdata-qa
git status --short
git pull --ff-only origin feat/stakeholder-profile-v2
npm run qa:ctis-labeling-migrate
npx prisma generate
npm run typecheck && npm test && npm run build && systemctl --user restart ctis-masterdata-qa
```

If the migration/test/build fails, **do not restart**. If the main database
migration has already been applied, the script still checks whether the new
CTIS label migration is the only pending one.

## QA verification
- Existing stakeholders still show `Belum ditetapkan` for Labeling CTIS.
- Assign D34 → K/L Pusat and D43 → TIK; verify the profile and optional column.
- Change an existing labeled stakeholder's Pembina; verify dependent select
  clears the label, and saving without an appropriate label keeps no stale pair.
- Attempt D41 → Pendidikan through API and XLSX; validation rejects it.
- Clear Pembina and select Internasional or Lainnya; profile displays it.
- Download XLSX, set `labeling_ctis` to `KL_PUSAT` for a D34 row, preview,
  confirm and verify only intended fields changed.
- Verify stale versions, mismatched stakeholder IDs and archived rows still
  block UPDATE-ONLY. NDA, IP whitelist and logos remain outside bulk export.
- Verify unauthorized readers cannot download private XLSX.
