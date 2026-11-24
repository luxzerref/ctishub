-- Additive storage-only index for isolated CTIS QA.
-- Existing CTIS documents, versions, stakeholder links, NDA records,
-- and Nextcloud files are not modified by this migration.

CREATE TABLE "nextcloud_file_index" (
    "id" TEXT NOT NULL,
    "folderKey" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "providerFileId" TEXT,
    "providerEtag" TEXT,
    "sizeBytes" BIGINT,
    "mimeType" TEXT,
    "modifiedAt" TIMESTAMPTZ(6),
    "lastSeenAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "nextcloud_file_index_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "nextcloud_folder_sync" (
    "folderKey" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'never',
    "lastAttemptAt" TIMESTAMPTZ(6),
    "lastSuccessAt" TIMESTAMPTZ(6),
    "lastErrorCode" TEXT,
    "itemsCount" INTEGER,
    CONSTRAINT "nextcloud_folder_sync_pkey" PRIMARY KEY ("folderKey")
);

CREATE UNIQUE INDEX "nextcloud_file_index_folderKey_fileName_key"
    ON "nextcloud_file_index"("folderKey", "fileName");
CREATE INDEX "nextcloud_file_index_providerFileId_idx"
    ON "nextcloud_file_index"("providerFileId");
CREATE INDEX "nextcloud_file_index_folderKey_idx"
    ON "nextcloud_file_index"("folderKey");
