# QA — Unified document NDA metadata editor

## Scope
One document editor and one Save Metadata action for NDA/PKS only. The existing Document and StakeholderNda records remain separate logical entities; no schema migration. Common archive fields, stakeholder/activity links and agreement-specific fields share the UI. A single linked stakeholder is selected automatically. For multiple linked stakeholders, edit one agreement at a time; other agreements and existing approvals/designations are preserved. Newly added links and an agreement can be saved together. Archive-only mode remains explicit.

Classification/notes are common document fields for new records; do not create redundant agreement copies. An already identical legacy classification, note or additional reference follows the edited common field for the selected NDA; differing legacy values are retained as specific fields. Archive reference/date remain separate optional fields; do not infer signing/effective dates or either party number from archive fields. Existing metadata stays in PostgreSQL. Document ID and file bytes in Nextcloud are unchanged.

The NDA endpoint validates category, body, active stakeholder links, live role grants and document revision. Agreement revision is checked against updatedAt and an existing record cannot be reassigned from another document/stakeholder. Existing legacy unbound records can be explicitly reused. The registry save and selected NDA mutation share a Serializable transaction when both are edited. Agreement-only updates avoid rescanning the folder and preserve archive write permissions; the existing document ID/revision and stakeholder association are checked. Registry-only mode remains available with its original write grant. Old NDA APIs remain for compatibility. File state, expiry, primary selection and approval are distinct.

## QA checks (synthetic records)
1. Edit a linked NDA: one editor, one save button; verify both archive and agreement data and stakeholder relationship after refresh.
2. Register an unregistered indexed NDA and choose a stakeholder and fill agreement metadata in the same save. Test adding a new link to an existing registration.
3. Try an invalid date, duplicate number, stale agreement update, unrelated legacy record, or revoked permission; neither the registry nor the NDA change should commit in a combined save.
4. Use a document linked to two stakeholders. Select one and edit its metadata, verify the other record, approval, designation and links stay unchanged.
5. Test matching/different legacy classification, notes and references. Preserve values and date semantics. Test archive-only with incomplete NDA details, and NDA-only permissions.
6. Confirm generic documents retain their normal editor, and stakeholder primary selection/reminders still work.
7. Verify actual PostgreSQL transaction rollback and browser layout on light/dark/mobile. Unit tests mock database operations; they do not replace QA integration verification.

No dependency, migration, provider write, automatic approval or primary selection change. Deploy only after lint, typecheck, unit tests and build.
