# QA — Document Identity and Lifecycle, phase 1

## Scope

The immutable CTIS document ID is the logical identity. A Nextcloud file ID and ETag identify the last accepted provider representation; folder/name are mutable locators. PostgreSQL keeps metadata and relations, while Nextcloud stores bytes. No new dependency, schema migration, data reset, or provider write is required by this phase.

Use existing QA feature flags `CTIS_DOCUMENT_REGISTRY_ENABLED=true`, `CTIS_DOCUMENT_INDEX_ENABLED=true`, `CTIS_DOCUMENT_RELINK_ENABLED=true`; preserve current read, category and administrator permissions. Auto-rename reconciliation runs only during an explicit successful folder sync, with category write/reference grants. It accepts exactly one same-folder match by existing File ID AND ETag, old name absent, destination free, and a sufficiently current complete scan. Audit and index update are transactional. Any uncertainty, conflicting location, changed ETag or move to a different category requires review. Do not change provider configuration or widen permissions to get a match.

Registered profiles from Pusat Dokumen and stakeholder documents use `/documents/detail?document=<id>`; legacy folder/file URLs are still accepted but remain locators. Live preview/download checks known registered File ID and ETag rather than trusting the cached list. Unverified historical records without complete identity require separate recovery; do not adopt a replacement automatically.

For same-category rename/move repair, use **Perbaiki Tautan** when necessary; cross-category repair checks both category permissions. A changed ETag after relink remains flagged. For same-name replacement or changed ETag, use **Tinjau Versi / Pengganti → Periksa File Terbaru**. Review the candidate in Nextcloud itself, verify that the document and ALL stakeholder/activity relations are still appropriate, enter a reason and explicitly confirm. Confirmation rechecks live File ID/ETag, revision, current/historical owner conflict, and atomically records version/index/audit. No join rows or formal NDA approvals are changed. If this is an unrelated document, do not confirm; give the file a distinct name and register it separately. The unique folder/name constraint prevents two simultaneous registrations of one locator. No automatic delete, copy, overwrite, or historical binary restoration. Up to 20 recent metadata version observations are shown; Nextcloud history/trash/backup is required to recover old bytes.

## QA scenarios — synthetic files only

1. Create a test stakeholder, upload a PDF, verify identity and set metadata, link an activity. Record document ID, revision, provider ID/ETag, and link counts.
2. Rename within the same Nextcloud folder. Sync; if ETag unchanged and no collision, one rename is reconciled; the same document ID and links remain. Open from the stakeholder profile and saved registered URL. If ETag differs, repair locator then explicitly review the changed version.
3. Move to an approved different category, sync source and destination, relink manually; verify permissions, index, and stable URL. Do not test using real NDA records.
4. Delete a test file externally, sync; missing retains metadata/links. A timeout must not prove absence. Restore or upload a candidate at the old name; sync should flag changed. Preview/download through original registration must refuse mismatched identity before review.
5. Review replacement and decline: no writes. Review again, verify candidate, confirm with reason; document ID, title, reference/date, stakeholders and activities unchanged, accepted ID/ETag and version advance and audit exists. No change to NDA approvals.
6. Try stale revision, candidate changed between review and confirm, conflicting current/historical identity, archived record, no baseline ID, and users without category grants. No partial metadata/version writes.
7. Verify light/dark/mobile, old URLs, unregistered files, and unchanged upload/editor/archive behavior. Run lint, typecheck, unit tests, build before restart. Test actual database transaction and Nextcloud behavior in QA only.

Deferred: upload/registry recovery for missing baseline identity, explicit NDA-to-document relation, storage of historical file bytes, cross-category automatic reconciliation, registering unrelated replacement while retaining the same occupied locator, and full business lifecycle audit. Do not migrate or delete existing records for this phase.
