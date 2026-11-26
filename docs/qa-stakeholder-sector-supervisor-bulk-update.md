# QA — Pembina Sektor and update-only stakeholder XLSX

## Scope
This introduces a new nullable, internal CTIS `pembina_sektor` classification, independent of SKT sector codes, with the following permitted values:
- D34 — Direktorat Keamanan Informasi Vital dan Data Strategis
- D41 — Direktorat Keamanan Siber dan Sandi Keuangan, Perdagangan, dan Pariwisata
- D42 — Direktorat Keamanan Siber dan Sandi Energi dan Sumber Daya Alam
- D43 — Direktorat Keamanan Siber dan Sandi Teknologi Informasi dan Komunikasi, Media, dan Transportasi
- D44 — Direktorat Keamanan Siber dan Sandi Industri
- INT — Internal Uker BSSN (kategori internal, bukan direktorat)

No stakeholder is automatically assigned. Existing records remain NULL / Belum ditetapkan. This is NOT a replacement for Sector/SKT or Industry Subsector.

## Workflow
1. In the Stakeholder list, choose **Update Massal XLSX** (requires `stakeholders:read`, `stakeholders:update`, and `stakeholders:import`).
2. Download one batch (maximum 250 existing non-archived stakeholder rows). Use batch 2+ if necessary.
3. Edit the **Update Stakeholder** sheet in Excel. Keep `stakeholder_id`, `code`, `version` untouched; use the *Petunjuk* sheet for valid Pembina Sektor options.
4. Empty cell = retain existing data. Use `__CLEAR__` only to explicitly clear an optional field. Never use formulas or change the sheet name/identity columns.
5. Upload XLSX, click **Pratinjau Update**, inspect field-by-field diffs and invalid/stale rows.
6. Click **Update Stakeholder** only when every row is valid. Server recalculates the preview, verifies the file hash and version per row, and updates all changed records in a single serializable Prisma transaction. Audit Log + stakeholder activity are written by the existing mutation service.
7. A changed version, unknown stakeholder, wrong code, invalid option or relationship causes the entire commit to fail/roll back. Download a fresh file after another editor modifies data.

The existing **Import CSV/XLSX** remains CREATE-ONLY and does not overwrite existing stakeholder data. This new bulk feature never creates or deletes records. NDA, IP whitelist, document relations, and logo bytes are not included in the export or update.

## Migration approval / QA isolation
**Do not apply to production.** Schema changes require architecture/integrator review and a restorable backup before migration. The original additive migration `20261127040000_stakeholder_sector_supervisor` adds the nullable TEXT column, five-code CHECK constraint, and index. A separate **forward migration** `20261127053000_stakeholder_supervisor_internal_uker` expands the CHECK constraint to allow `INT` while retaining D34–D44. Neither migration rewrites existing rows. Do not modify the historical migration because it may already be applied to QA.

After a backup, on the approved QA VM from `~/ctishub-masterdata-qa`:

```bash
git status --short
git pull --ff-only origin feat/stakeholder-profile-v2
npm run qa:sector-supervisor-migrate
npx prisma generate
npm run typecheck && npm test && npm run build
systemctl --user restart ctis-masterdata-qa
```

The guarded migration script accepts **only** the two known migrations if neither has been applied, or **only** the forward INT migration if the original has already been applied. It refuses unrelated pending migrations, non-QA database name/user/host, non-production Node mode, or noninteractive execution; it prompts for `MIGRATE ctis_management_qa PEMBINA`. If any verification fails, STOP and investigate before build/restart.

## QA smoke tests
- Existing sector, organisation type and optional subsector remain unchanged after choosing Pembina Sektor.
- Assign **Internal Uker BSSN** in a profile; its stored code is `INT`. Verify the profile shows the descriptive label.
- Export XLSX and select `INT` in the Pembina Sektor dropdown; confirm preview and update-only round-trip work without changing other fields.
- Create/edit a synthetic stakeholder with D41; verify the profile, optional table column and XLSX export show D41.
- Download; set a second row to D43; preview shows only that field, commit succeeds, history is audited.
- Blank an existing field: no change. `__CLEAR__` on an optional value explicitly clears it.
- Edit valid status, PIC and year/date data in the XLSX; validate profile details and original date precision.
- Alter stakeholder ID/code/version or input D99; commit is blocked and no rows are updated.
- If another editor updates a profile after XLSX download, a stale version blocks the full batch.
- Unauthorized read-only user cannot download the XLSX or perform preview/update.
- XLSX formulas, extra columns, oversized files and archived stakeholders are rejected.
- Verify create-only Import remains separate and functional.

Rollback: revert application code, retaining the additive database column/index. Do not drop existing data as part of rollback.
