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
