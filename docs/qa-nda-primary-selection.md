# QA: NDA metadata in Pusat Dokumen and primary designation

## Data model and UI
- Existing StakeholderNda remains the canonical agreement record per stakeholder/document association. The file, Document ID, approval records and metadata are retained. Add agreementStage (unknown/draft/final) and selectionStatus (unselected/primary/historical); these are independent of expiry. A partial unique PostgreSQL index enforces one primary per stakeholder, and a check constraint requires primary to be a final document-bound agreement. Preserve this manually authored index and check constraints during future migrations.
- All existing records start unknown/unselected. No inference from filenames, expiry dates, old approvals or current implementation status. No file upload, rename or delete is triggered.
- Pusat Dokumen → NDA/PKS → detail → Edit Metadata opens the full agreement form and the separate generic archive/relationship editor. For an already-linked document, select a stakeholder; existing metadata is loaded from PostgreSQL. If an old unbound record exists, explicitly reuse it; otherwise create a record. Save the document-stakeholder relation first for new files. The two forms have separate save actions. At least one known agreement reference remains required. No NDA fields are added to generic correspondence forms.
- Stakeholder → NDA & Persetujuan: no full metadata editor. Select one linked final agreement, confirm, save. Old primary becomes historical in a Serializable transaction, with audit. Draft, unknown-stage, expired, future-effective and unbound records cannot be newly selected. Final agreements with unknown expiry may be selected only explicitly; unknown validity is shown, not inferred active. Existing primary remains selected if it expires. Clearing selection does not delete anything. No automatic approval or implementation change.
- Metadata edits cannot detach a primary or change its stage away from final; first change/clear the selection. File availability/identity remains a separate document lifecycle concern; designation alone does not prove the cloud file is present or unchanged.
- List badge, new nda_validity filter and reminder totals use primary agreements only. No formal record = missing; existing records but no chosen primary = not_selected. Historical records remain visible in the stakeholder tab. Legacy nda_status API remains compatible.

## QA deployment
Use exact migration 20261209090000_nda_primary_selection via src/scripts/qa-nda-primary-migrate.ts check/apply (prior NDA metadata migration must already be applied). Requires the existing isolated QA worktree/database, verified migration history, protected pg_dump, rolled-back rehearsal and interactive confirmation MIGRATE ctis_management_qa NDA PRIMARY. Never reset DB. Do not run against production.

## Acceptance
- Open a linked NDA document and edit metadata in Pusat Dokumen. Check other categories retain normal form.
- Reuse an old unbound agreement and preserve both numbers, signers, dates and approvals. Create new metadata only when appropriate.
- Confirm a final candidate, designate in stakeholder tab, select a different final candidate, then clear designation; audit and one-primary invariant hold. Try draft, unconfirmed, unrelated, archived, expired, pending and stale selection. Preserve all old records.
- Check H-31/H-30/H0/expired/indefinite/unknown, list filters and reminder totals. Old expired historical agreements must not generate primary reminder counts.
- Verify restricted permissions, light/dark/mobile, Nextcloud rename/replacement behavior and all existing approval/implementation flows. Review actual DB migration and UI before production.
