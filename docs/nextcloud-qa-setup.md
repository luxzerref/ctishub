# Nextcloud integration: QA stages 1 and 2

The parent folder name in Nextcloud is exactly **[ JUSTCTIS-HUB ]**.
It contains six stakeholder document folders, six internal document folders,
and a separate two-folder Galeri Kegiatan subtree. The user has already
created these 17 subfolders in the Nextcloud UI/WebDAV.

## Server-side configuration (QA only)

On /home/misp/ctishub-masterdata-qa edit **.env.production.local**,
which must remain local (permissions 0600). Add:

    NEXTCLOUD_WEBDAV_BASE_URL="https://drive.bssn.go.id/remote.php/dav/files/ACCOUNT_ID"
    NEXTCLOUD_WEBDAV_USER="WEBDAV_USERNAME"
    NEXTCLOUD_APP_PASSWORD="APP_PASSWORD"
    NEXTCLOUD_ROOT_PATH="[ JUSTCTIS-HUB ]"

Replace ACCOUNT_ID with the ID shown in the owner's WebDAV URL. A shared folder
under a different technical account must use the actual account's DAV endpoint
and the agreed folder sharing path. Do not put passwords into GitHub, client-side
variables or terminal screenshots. Use a dedicated app password and approved
Nextcloud account with least privilege.

Restart the QA user service after setting environment variables:

    cd ~/ctishub-masterdata-qa
    git pull --ff-only origin feat/stakeholder-profile-v2
    npm run typecheck
    npm test
    npm run build
    systemctl --user restart ctis-masterdata-qa

Open http://10.12.10.76:3002/documents after login. The app does NOT
need credentials at build time: configuration is read only when the
authenticated server API is called.

## Stage 1 capabilities

- File-manager UI for the exact 12 agreed document categories.
- Live read-only WebDAV PROPFIND listing (Depth 1).
- Metadata shown: filename, type, size, modification time.
- Protected Nextcloud API: documents:read plus stakeholder-nda:read,
  stakeholders:read or administration:read, depending on the folder.
- No remote file download, bulk sync, delete or direct file URL. Stage 2 supports controlled uploads.
- No Postgres document records / stakeholder or activity linking yet.
- Gallery photos are NOT mixed into the document manager.
- Existing /reports route is kept unchanged.

**Security:** CTIS QA is currently HTTP. No real sensitive document upload or
download from the browser until HTTPS and per-document ACL/audit are ready.
Nextcloud itself already supports HTTPS, but that does not secure the
browser-to-CTIS path.


## Stage 2: Direct upload from Pusat Dokumen (QA only)

Explicitly enable upload in the QA .env.production.local file:

    CTIS_NEXTCLOUD_UPLOAD_ENABLED="true"

Build and restart the QA user service. Navigate to /documents, pick a
document category, then click Unggah Dokumen and choose a file.

Only administrators with documents:read and
administration:manage-master-data can upload. NDA also requires
stakeholder-nda:create; other stakeholder files require stakeholders:update;
internal files require administration:read. The backend re-checks every
permission and enforces the same-origin browser request.

Only one PDF/DOCX/XLSX/PPTX up to 20 MiB per upload is supported.
WebDAV HEAD checks for duplicates; PUT uses If-None-Match: * to refuse
overwriting an existing file. The server records upload-attempt and
upload-result audit log entries, and no file bytes are saved in PostgreSQL.

IMPORTANT: upload currently stores a file in the selected Nextcloud category
but does not link it to a CTIS stakeholder or activity. That metadata and
attachment layer is the next stage. No download, preview, delete, photo upload,
or file sharing is implemented here.

CTIS QA is HTTP and must be used for synthetic non-sensitive test files only.
Use HTTPS for both CTIS and Nextcloud before allowing real NDAs, personal
contact forms or restricted internal files. For production, add malware
scanning and record-level ACLs before broadening access.

## Stage 3: Registrasi metadata (migrasi aditif QA)

Stage 3 adds four PostgreSQL tables: documents, document_versions,
document_stakeholders and document_activities. It does not change existing
stakeholder_ndas or the original Nextcloud document bytes.

Run the following ONLY in the isolated QA directory, after backing up the QA database:

    cd ~/ctishub-masterdata-qa
    git pull --ff-only origin feat/stakeholder-profile-v2
    npm run qa:documents-migrate
    npx prisma generate
    npm run typecheck && npm test && npm run build

The interactive migration command validates the exact directory, production
runtime, local database ctis_management_qa and role ctis_app_qa. It verifies
the live PostgreSQL identity and rejects other pending migrations before
executing Prisma migrate deploy. No database outside QA is supported.

When migration and build succeed, add to QA .env.production.local:

    CTIS_DOCUMENT_REGISTRY_ENABLED="true"

Then restart systemctl --user restart ctis-masterdata-qa. If flag is false,
the previous Nextcloud file listing stays available and mutation API is off.

File statuses in Pusat Dokumen:
- Belum Diregistrasi: Nextcloud file has not been entered into CTIS DB
- Belum Dikaitkan: DB metadata present, but no stakeholder/activity links
- Terkait: file linked to stakeholder and/or activity records
- Perlu Peninjauan: Nextcloud file-ID/ETag differs from registration
- File Tidak Ditemukan: previously registered file no longer in folder

Administrators may edit metadata, search and link multiple stakeholders and
activities per file. Files uploaded through CTIS are automatically registered
without links after successful WebDAV PUT. Existing Nextcloud files appear
without automatic associations; linking requires an operator.

Metadata updates are audited with optimistic revision checking. The
application never infers organizational links from filenames, silently
overwrites a changed file, or moves/deletes files during registration.
File bytes remain in Nextcloud, and the current QA HTTP endpoint must
be tested with synthetic documents only.

The next phase will display linked documents within individual stakeholder
and activity profile pages, improve NDA dual-party metadata, and implement
record-specific access, previews, downloads and version reconciliation.

Stage 3 metadata and relation names are visible only to CTIS document admins
with the appropriate cross-module read grants; regular folder readers retain
an ordinary filename listing pending the record-level ACL phase.


## Stage 4: Preview and recoverable archive (QA only)

After completing stage 3 migration + prisma generate, pull latest QA commit.
Back up ctis_management_qa again and run:

    npm run qa:archive-migrate
    npx prisma generate
    npm run typecheck && npm test && npm run build

The migration script checks the isolated QA directory, local database/user,
and confirms the exact pending archive migration before proceeding.
It adds metadata fields to documents; no existing document rows or Nextcloud
files are modified by the migration itself.

After a successful migration and build, add to .env.production.local:

    CTIS_NEXTCLOUD_VIEW_ENABLED="true"
    CTIS_NEXTCLOUD_ARCHIVE_ENABLED="true"

Restart only the ctis-masterdata-qa user service.

Preview: In Pusat Dokumen, use **Lihat** for PDF displayed inside JUSTCTIS
via an authenticated, audited server-side WebDAV GET. Use **Unduh** for PDF,
DOCX, XLSX and PPTX. This does not expose WebDAV tokens or remote Nextcloud
URLs to browsers. The limit is 25 MiB and both flags require Stage 3 registry.
Preview/download is restricted to document admins plus category read permission.

Delete: **Hapus** means RECOVERABLE ARCHIVAL, not permanent WebDAV DELETE.
If a file was uploaded directly to Nextcloud and is still unregistered, an
administrator may archive it directly: CTIS automatically creates minimum
document metadata and a first version, and reserves the archive operation
atomically before WebDAV MOVE. Registered documents must have no stakeholder
or activity links before archiving. The user confirms by typing HAPUS. The server validates
file-id and ETag, reserves the document (preventing concurrent metadata
changes), records an audit request, and uses WebDAV MOVE with Overwrite:F
and If-Match to place it in:

    [ JUSTCTIS-HUB ]/Arsip Terhapus/<unique-file-name>

The archive directory is created automatically on the first successful
attempt to archive. Original file name and category remain in PostgreSQL,
alongside version records and an audit event. The entry disappears from its
old category; it can be manually recovered through an administrator-reviewed
move in Nextcloud. An automated restore UI is not yet implemented.
A missing, changed, already-linked file, or a file without a stable provider ID
and ETag is not archivable. The backend also blocks unregistered files whose
Nextcloud file ID is already assigned to a different CTIS document, avoiding
accidental data loss caused by renames or moves.

If WebDAV succeeds but PostgreSQL completion fails, JUSTCTIS returns a
warning and leaves the record flagged for administrator repair. It does not
attempt a dangerous automatic DELETE or retry. Never click Hapus again
without verifying file state in this condition.

The QA browser-to-CTIS link is still HTTP; use only synthetic/non-sensitive
documents. Before production use, provide HTTPS, granular document ACLs,
malware scanning and retention/restore policy approval.


## Stage 4b - Repair link after a rename or move in Nextcloud

Opt-in QA environment variable:

    CTIS_DOCUMENT_RELINK_ENABLED="true"

After a successful QA build and restart, open Pusat Dokumen. For a registered
row with **File Tidak Ditemukan**, click **Perbaiki Tautan**.

- The system searches at most 12 permitted CTIS document folders by the
  ORIGINAL Nextcloud file-id, not filename similarity.
- The operator verifies the candidate filename and target folder, selects
  the candidate, checks an explicit confirmation, and clicks Tautkan Ulang.
- The POST endpoint independently checks the current source and destination
  listings, their file-ids and ETags, source DB revision, duplicate destination
  registration and source/destination permissions.
- A successful operation updates the same PostgreSQL documents row (locator,
  provider ETag and metadata revision) and creates an audit event.
  No WebDAV MOVE, DELETE or binary file read occurs; document versions and
  stakeholder/activity associations are retained.
- When Nextcloud changed a file's actual file-id, no match is offered. When
  an expected file-id is unavailable, search is refused. When a folder listing
  was truncated to 500 entries, ambiguous or uncertain outcomes are refused.
  Files moved outside the 12 mapped folders cannot be matched automatically.
- Use a synthetic/non-sensitive document on the current HTTP QA server.
  Confirm the original document ID and relationships remain unchanged.


## Stage 4c - Linked documents in stakeholder profiles and unified document detail

No Prisma migration is required. With CTIS_DOCUMENT_REGISTRY_ENABLED=true,
registered document_stakeholders joins are now read directly by the
stakeholder profile. The **Dokumen** tab lists all authorized file categories.
The **NDA & Persetujuan** tab shows an additional
**Dokumen NDA/PKS Terkait** section sourced from the same registry.

Important: stakeholder_ndas is a separate formal agreement/approval register.
Linking a Nextcloud PDF in Document Registry does NOT create a formal NDA
approval, signature, validity or contractual status. Keep the two visible
as separate sections until explicit formal data reconciliation is designed.

Pusat Dokumen table now has only **Lihat** in its actions column.
The profile at /documents/detail?folder=<catalog-key>&file=<encoded-file>
contains server-proxied PDF preview, metadata, stakeholder and activity links,
a conditional metadata editor, download and recoverable archive action.
Previously registered file IDs and document links remain unchanged.

New linked-documents API requires documents:read, stakeholders:read,
administration:manage-master-data and activities:read. It filters each
folder by the relevant NDA/stakeholder/internal category permission and
excludes archived or archiving documents. It does not expose Nextcloud
credentials or read file bytes to the profile API.

Test with a synthetic linked NDA on QA over HTTP before production use.
On a linked file, Hapus is intentionally disabled until associations are
removed via Edit Metadata. Never bypass the live permission checks.


## Read-only Nextcloud diagnostics when document listing gives 502

QA-only command (never use production service secrets):

    cd ~/ctishub-masterdata-qa
    npm run qa:nextcloud-diagnose

Optional different fixed category:

    npm run qa:nextcloud-diagnose -- sop

Requires .env.production.local as with normal Next.js production.
It checks the exact WebDAV PROPFIND request (12-second timeout, 2MB limit)
and prints only category, registry flag, HTTP status, elapsed time, response
size and a sanitized transport error code. It does not print App Passwords,
Nextcloud account paths, document names, or file contents, and never modifies
Nextcloud or PostgreSQL.

Expected success is "WebDAV HTTP status: 207" with the response below 2MB.
A non-207 status, timeout, DNS/TLS failure, or oversized response suggests
different remediation. Also inspect the QA service log without secrets:

    journalctl --user -u ctis-masterdata-qa -n 80 --no-pager

When the file browse fails, "Status metadata belum dapat diperiksa" in
the footer means the registry state is UNKNOWN, not that it was disabled.
Do not reset migrations or re-upload sensitive files during this outage.


## Stage 5 - PostgreSQL file index + independent PDF loading (QA)

This phase is **additive**: two tables, nextcloud_file_index and
nextcloud_folder_sync, do not replace document registry, NDA entries,
versions, stakeholder associations, or audit. Nextcloud continues storing
the original file bytes; no documents are moved by this migration.

Deployment order (QA ONLY; no production port 3001 operations):

    cd ~/ctishub-masterdata-qa
    git pull --ff-only origin feat/stakeholder-profile-v2
    # Take a verified ctis_management_qa backup first.
    npm run qa:index-migrate
    npx prisma generate
    npm run typecheck && npm test && npm run build

Set in .env.production.local AFTER a successful migration and build:

    CTIS_DOCUMENT_INDEX_ENABLED="true"

Restart only ctis-masterdata-qa (systemctl --user restart).

Under this flag GET /api/v1/documents/nextcloud?folder=<key> reads
PostgreSQL. It does NOT call Nextcloud. It may show only **registered**
documents before the first successful complete folder synchronization;
these are labeled "Belum Diverifikasi", NEVER falsely "missing".
The other unregistered files will appear after a successful sync.
A failed refresh retains the last successful indexed inventory, metadata
and relationships and displays a stale-sync status.

Admins use "Sinkronkan Nextcloud" in the selected category. This sends a
separate, same-origin, audit-protected POST request to
/api/v1/documents/nextcloud/sync?folder=<key>. It reads Nextcloud through
PROPFIND (up to 30 seconds in the sync flow only) and atomically publishes
one complete folder snapshot. If the response is truncated to 500 items,
or WebDAV responds with an error/timeout, the prior inventory stays intact.
No automatic matching of NDA/stakeholder documents by filename occurs.
Neither a failed scan nor empty index proves that a file was deleted.

"Muat ulang" reloads the current DB index; "Sinkronkan Nextcloud" is the
separate provider refresh. This release intentionally does NOT install a
systemd timer or perform unbounded background polling; scheduled sync
should follow administrator validation of load, provider rate limits,
permissions and the first scan.

Uploads made via JUSTCTIS insert a conservative index entry immediately,
without inventing an ETag or provider file ID. A successful Nextcloud
sync populates those fields. The existing metadata registration still
verifies Nextcloud live for writes. Archive still requires live provider
identity checks; after a confirmed move, its indexed old location is
deleted inside the metadata finalization transaction.

The standalone DocumentPdfPreview makes a separate authenticated,
audited fetch to JUSTCTIS' proxy (which retrieves PDF bytes from Nextcloud).
Metadata and stakeholder links render independently. The PDF has its own
loading indicator, retry state and error message. Browser Blob URLs are
revoked when the viewer is closed or retried; no WebDAV password or URL
is disclosed to the browser. This component does not cache PDFs in
PostgreSQL.

If the previous PROPFIND consistently times out, the DB index can still
render already registered documents, but the initial full inventory
CANNOT be populated until connectivity or Nextcloud performance is
addressed. Do not misinterpret "empty" as deletion or availability.
Use only synthetic documents on QA HTTP, and continue TLS/document ACL
work before production.


## Detail Dokumen: render metadata first, PDF in its own loading region

The detail route is now **server-rendered directly from PostgreSQL** after
checking document and category permissions. It reads one indexed file and/or
one registered Document with its stakeholder/activity relationships. It does
NOT call WebDAV, load the entire Nextcloud folder, or wait for a PDF before
rendering the metadata. The initial UI has no "Memuat informasi dokumen
Nextcloud" gate.

The DB-only GET /api/v1/documents/profile?folder=<key>&file=<name>
is used only to refresh metadata after an edit. It enforces live document,
category and cross-module permissions, never discloses sensitive registry
relationships without the required admin grants, and has Cache-Control:
private, no-store. It never fetches Nextcloud file contents.

The separate DocumentPdfPreview is mounted alongside the metadata pane.
Its independent request goes through CTIS' existing protected, audited
binary proxy. If Nextcloud is slow or times out, only the PDF pane shows a
loading/error/retry UI, while PostgreSQL metadata remains visible.

Registered documents remain visible from Document and DocumentVersion
even when CTIS_DOCUMENT_INDEX_ENABLED is still false, the index is empty,
or provider synchronization times out. Without verified provider identity
the status is "Belum Diverifikasi"; NEVER automatically assert "File Tidak
Ditemukan", and Hapus remains disabled. Only PDF preview/download attempt
a live provider request, with the existing permission/audit protection.
Unregistered documents must first be seen by the index, so their metadata
cannot be invented from a URL alone.

QA deployment after an already-applied stage-5 index migration:
pull the branch, run typecheck/test/build, and restart ctis-masterdata-qa.
No additional database migration or Nextcloud configuration is necessary
for this metadata-first detail improvement. If the stage-5 index migration
is not yet installed, keep CTIS_DOCUMENT_INDEX_ENABLED=false and finish
that separate step before activating the index.


## Stage 5b - Verify one linked file without scanning the folder (QA)

A document linked to SH0006 can still show "File: Belum Diverifikasi".
This means the provider file-ID/ETag is not yet present in the PostgreSQL
inventory. It does **not** mean stakeholder links were lost.

The document detail now shows two independent statuses: file identity and
stakeholder/activity relations. Under CTIS_DOCUMENT_INDEX_ENABLED=true and
CTIS_DOCUMENT_REGISTRY_ENABLED=true, admins see "Verifikasi File" on a
registered file marked unverified. Clicking sends a same-origin, audited
POST to /api/v1/documents/nextcloud/verify. The server performs a metadata
only WebDAV PROPFIND with Depth:0 on the single encoded file path rather
than enumerating all sibling files. It accepts only a unique exact path
with a valid provider file ID and quoted ETag.

The historical Document.providerFileId AND Document.providerEtag must match
the live file properties; an absent historical identity, edited ETag,
changed File ID, renamed/missing file or ongoing archive causes rejection.
Do not implicitly trust a PDF preview success or a filename match.

After a positive match, PostgreSQL nextcloud_file_index is updated for
that file only inside a serializable audited transaction. No file bytes,
Nextcloud file, document metadata, versions, NDA approval or stakeholder/
activity join is modified. This does not mark the whole folder synced.

Failed provider requests leave the metadata, relations, and old index
unchanged. A negative match requires manual review or "Perbaiki Tautan"
when appropriate, not guesswork. Because the verification request still
contacts Nextcloud it may time out independently from the DB-backed
document profile; the PDF viewer and metadata remain available.

No new Prisma migration is needed beyond Stage 5's existing index tables.
On QA, pull branch, typecheck, test, build, restart ctis-masterdata-qa.
Use an artificial non-sensitive file for the initial verification test;
production port 3001 remains untouched.


## Stage 5c - Why Verifikasi File is disabled, and fast single-file preview

The "Relasi: 1 stakeholder" badge comes from PostgreSQL
document_stakeholders. It is independent of the provider identity status.
If "File: Belum Diverifikasi" appears, the metadata is linked but the
File ID/ETag has not yet been confirmed in the current index.

When the "Verifikasi File" control is disabled (rather than silently absent),
the server-side CTIS_DOCUMENT_INDEX_ENABLED flag is not true. Verify only
the one safe, non-secret setting in .env.production.local:

    cd ~/ctishub-masterdata-qa
    grep -n '^CTIS_DOCUMENT_INDEX_ENABLED=' .env.production.local

The flag must be "true", but ONLY after the additive QA index migration
has been completed. Restart ctis-masterdata-qa after editing the file.
Do not copy/paste or disclose the full environment file, and never change
production port 3001 for this QA fix.

PDF preview and download now inspect only the selected file by a
Depth:0 WebDAV PROPFIND, followed by a conditional GET of the PDF
through the existing audited JUSTCTIS proxy. They no longer enumerate
all files in the folder before retrieving PDF bytes. The verification
endpoint remains stricter than preview: it will not certify a file
without both an original and current matching File ID plus ETag.

No DB migration is needed for the preview optimization or disabled-control
explanation, assuming the Stage 5 index migration has already succeeded.
The database-backed metadata and stakeholder links render immediately;
any Nextcloud timeout remains isolated inside the PDF preview area.
