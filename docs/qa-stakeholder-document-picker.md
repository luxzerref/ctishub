# QA — Pilih dokumen dari Pusat Dokumen

From Stakeholder → Dokumen, keep Unggah untuk Stakeholder for new files. Pilih dari Pusat Dokumen lists the six stakeholder document categories permitted for that actor. The feature requires the existing registry flag and relevant read/write grants; it is independent of the upload flag.

Choose a category, search by title/filename/reference, inspect the selected record, confirm and attach. Registered records retain their document ID, metadata, versions, other stakeholder and activity relations; only the requested join row and revision increment are recorded with audit. An exact repeated link is a no-op. Indexed, unregistered files may be registered once with minimal metadata and one link, only after checking the live file identity and confirming no current or historical owner. No file bytes are copied, uploaded, downloaded or modified by the attach operation. The standalone preview link still follows existing authorized document access rules.

The list reads PostgreSQL only. A new attachment verifies the exact file through Depth 0 PROPFIND, then rechecks active stakeholder, permissions, identity, revision and uniqueness inside a Serializable transaction. Missing/changed/incomplete identities, archived records, conflicts and concurrent edits are blocked. A successful attach does not alter any NDA approval record. Registration of an unindexed file requires sync first; missing baseline identity requires separate recovery. File listing is bounded and requires existing supported file formats. A same-content file uploaded under a different identity/name is not automatically detected.

QA synthetic file cases:
- Upload via Pusat Dokumen; select the file from a stakeholder profile; check one registration and one cloud file, no duplicate upload.
- Attach the same document to a second stakeholder; verify the first link and activity links remain.
- Retry an already linked file; verify no duplicate join or revision increment.
- Sync a separately uploaded unregistered file; select and create one registration.
- Attempt attachment after rename, replacement, deletion, timeout or a concurrent metadata edit; verify refusal without partial writes.
- Check permission denial, archived stakeholders, old provider identities, light/dark and mobile display.
- Confirm link appears both in Stakeholder → Dokumen (and NDA tab if applicable) and Pusat Dokumen metadata after refresh.

No schema or dependency changes. Do not deploy production until the full test suite/build and QA browser scenarios have passed.
