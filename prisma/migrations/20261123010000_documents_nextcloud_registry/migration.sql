-- JUSTCTIS HUB / Nextcloud document metadata: additive only; does not touch existing NDA records.
CREATE TABLE "documents" (
  "id" TEXT NOT NULL,
  "folderKey" TEXT NOT NULL,
  "fileName" TEXT NOT NULL,
  "providerFileId" TEXT,
  "providerEtag" TEXT,
  "title" TEXT NOT NULL,
  "referenceNumber" TEXT,
  "documentDate" DATE,
  "classification" TEXT,
  "notes" TEXT,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "createdById" TEXT,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "documents_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "document_versions" (
  "id" TEXT NOT NULL,
  "documentId" TEXT NOT NULL,
  "versionNumber" INTEGER NOT NULL,
  "providerFileId" TEXT,
  "providerEtag" TEXT,
  "sizeBytes" BIGINT,
  "mimeType" TEXT,
  "observedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "document_versions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "document_stakeholders" (
  "documentId" TEXT NOT NULL,
  "stakeholderId" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "document_stakeholders_pkey" PRIMARY KEY ("documentId","stakeholderId")
);

CREATE TABLE "document_activities" (
  "documentId" TEXT NOT NULL,
  "activityId" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "document_activities_pkey" PRIMARY KEY ("documentId","activityId")
);

CREATE UNIQUE INDEX "documents_folderKey_fileName_key" ON "documents"("folderKey","fileName");
CREATE UNIQUE INDEX "documents_providerFileId_key" ON "documents"("providerFileId");
CREATE INDEX "documents_createdAt_idx" ON "documents"("createdAt");
CREATE UNIQUE INDEX "document_versions_documentId_versionNumber_key" ON "document_versions"("documentId","versionNumber");
CREATE INDEX "document_versions_documentId_observedAt_idx" ON "document_versions"("documentId","observedAt");
CREATE INDEX "document_stakeholders_stakeholderId_documentId_idx" ON "document_stakeholders"("stakeholderId","documentId");
CREATE INDEX "document_activities_activityId_documentId_idx" ON "document_activities"("activityId","documentId");

ALTER TABLE "document_versions"
  ADD CONSTRAINT "document_versions_documentId_fkey"
  FOREIGN KEY ("documentId") REFERENCES "documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "document_stakeholders"
  ADD CONSTRAINT "document_stakeholders_documentId_fkey"
  FOREIGN KEY ("documentId") REFERENCES "documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "document_stakeholders"
  ADD CONSTRAINT "document_stakeholders_stakeholderId_fkey"
  FOREIGN KEY ("stakeholderId") REFERENCES "stakeholders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "document_activities"
  ADD CONSTRAINT "document_activities_documentId_fkey"
  FOREIGN KEY ("documentId") REFERENCES "documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "document_activities"
  ADD CONSTRAINT "document_activities_activityId_fkey"
  FOREIGN KEY ("activityId") REFERENCES "ctis_activities"("id") ON DELETE CASCADE ON UPDATE CASCADE;
