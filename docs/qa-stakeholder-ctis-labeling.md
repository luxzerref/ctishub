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
| Not assigned (NULL) | Any of the 13 labels above, including Internasional → `INTERNASIONAL` and Lainnya → `LAINNYA` |

**Pembina Sektor is optional even when Labeling CTIS is filled.**
A label such as `PENDIDIKAN`, `KL_PUSAT`, or `TIK` can exist without a
known Pembina; the system must not automatically assign D34 or D43.
When Pembina is explicitly assigned, only the labels belonging to that
Pembina are allowed. Internasional and Lainnya have no matching assigned
directorate, so their Pembina must remain unset. Historical records keep their
original values until explicitly edited.

## User workflow
1. Stakeholder → Tambah/Edit → Pembina Sektor dropdown.
2. Without Pembina, the Labeling CTIS dropdown shows all 13 labels. When
   Pembina is selected, it shows only matching labels. Changing or clearing
   Pembina preserves an existing label if still valid; it clears only
   incompatible selections.
3. Save. The server revalidates the parent/child pair; database CHECK also
   enforces the hierarchy against direct updates.
4. Stakeholder detail shows Labeling CTIS and Pembina Sektor. The Stakeholder
   table has optional Labeling CTIS and Pembina Sektor columns under **Kolom**.
5. Import CSV/XLSX (CREATE-ONLY) additionally accepts optional `labeling_ctis`.
6. **Update Massal XLSX (UPDATE-ONLY)** exports a `labeling_ctis` column.
   Users can edit its code (see *Petunjuk* sheet). XLSX dropdown includes all
   13 labels; the server checks the effective pairing in **Pratinjau Update**.
   Invalid pairs block the entire batch. An empty Pembina is compatible with
   **any known label**. When changing to an assigned Pembina for a previously
   labeled row, update the label too, or enter `__CLEAR__` to remove the old
   label. Blank cells retain existing values. Older exported XLSX without
   `labeling_ctis` still imports for unrelated edits.

## Migration safety
**QA only; do not run on production.** Architecture/integrator review, a
restorable QA database backup, and a migration approval are prerequisites.
Initial migration `20261127060000_stakeholder_ctis_labeling` adds the
nullable TEXT column, CHECK and index. Forward migration
`20261128010000_ctis_label_without_supervisor` expands the CHECK to allow any
valid CTIS label when Pembina is NULL, without modifying stored stakeholder
data or the already-applied initial migration. The preexisting Pembina migrations
`20261127040000_stakeholder_sector_supervisor` and
`20261127053000_stakeholder_supervisor_internal_uker` are not changed.

The guarded script accepts **only** any unapplied subset of these four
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
- Clear Pembina on a D34/Pendidikan stakeholder: the Pendidikan label is
  retained; no automatic Pembina is assigned.
- When selecting D41 on a Pendidikan stakeholder, the incompatible label
  is cleared. An appropriate label can then be chosen.
- Attempt D41 → Pendidikan through API and XLSX; validation rejects it.
- With blank Pembina, select K/L Pusat, Pendidikan, TIK, Internasional or
  Lainnya; profile and mass XLSX both accept these known labels.
- Download XLSX, set `labeling_ctis` to `KL_PUSAT` for a row with empty
  Pembina, preview,
  confirm and verify only intended fields changed.
- Verify stale versions, mismatched stakeholder IDs and archived rows still
  block UPDATE-ONLY. NDA, IP whitelist and logos remain outside bulk export.
- Verify unauthorized readers cannot download private XLSX.
