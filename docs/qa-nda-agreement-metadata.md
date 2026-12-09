# NDA/PKS agreement metadata — QA

## Scope
- A single agreement editor in Stakeholder → NDA & Persetujuan. Pusat Dokumen displays the same agreement data and links to that editor.
- BSSN and stakeholder numbers, both signatories' names/titles, signing/effective dates, validity type and expiry, document association, classification and notes.
- The generic document record remains the archive/technical metadata. No file copies, inferred approvals or changes to implementation status.
- One formal agreement per document/stakeholder pair. A document shared by multiple stakeholders may have separate agreements. A document must be linked to that stakeholder and classified in NDA/PKS before association.
- Existing numbers remain unchanged unless explicitly edited. Older dates with an end date are fixed; missing end dates remain unknown, not indefinite.

## Reminder rules (WIB calendar days)
- Active: more than 30 days until expiry.
- Expiring: 1–30 days; today is a separate label.
- Expired: end date before today.
- Indefinite: explicitly selected, without expiry.
- Unknown: expiry not established; pending: future effective date.
- No NDA: no formal agreement. Linked PDF alone does not create a formal agreement.
- List badges/counts and filters reflect each formal agreement, including past records. Reminders are in-app, not email/Telegram notifications.

## Migration / deployment
Use the guarded QA script: `NODE_ENV=production npx --no-install tsx src/scripts/qa-nda-migrate.ts check`, then stop the QA service and run `apply` after testing and interactive confirmation. The script requires the exact local QA database and worktree, verifies migration history, makes a protected backup and rehearses the SQL inside a rolled-back transaction. Never use db push/reset. Do not restart after failed migration or failed build until reviewed.

## Acceptance checks
1. Open an existing stakeholder with a linked NDA document but no agreement. Create an agreement, select that document, enter both numbers and signatories and dates. Verify the same record in Pusat Dokumen and after refresh.
2. Edit the agreement via Pusat Dokumen's link and verify no duplicate agreement/file is created.
3. Confirm that an already associated document cannot create a second agreement for that stakeholder. Unrelated and non-NDA documents must be rejected.
4. Test fixed expiry at H-31, H-30, H-1, H0 and H+1 WIB; test unknown, explicit indefinite and future effective dates. Validate list badges/filter and multiple agreements.
5. Check migration retains row counts and all legacy values except deriving validity type from an existing expiry date. Review legacy numbers/unknown validity manually.
6. Rename an associated NDA and verify the link survives. Attempt to remove its stakeholder link or relink outside NDA/PKS: reject until the formal association is removed.
7. Verify users without NDA permissions cannot read or filter NDA data, and without appropriate write/link permissions cannot modify an association. Check light/dark and mobile UI.
8. Existing archive registration, attachments, approvals and implementation progress must remain intact.
