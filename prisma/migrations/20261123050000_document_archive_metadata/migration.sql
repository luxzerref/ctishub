-- CTIS QA document archival: metadata-only, additive, no file deletion.
ALTER TABLE "documents"
  ADD COLUMN "archivePendingAt" TIMESTAMPTZ(6),
  ADD COLUMN "archivedAt" TIMESTAMPTZ(6),
  ADD COLUMN "archivedById" TEXT,
  ADD COLUMN "archivedFromFolderKey" TEXT,
  ADD COLUMN "archivedFromFileName" TEXT;

CREATE INDEX "documents_archivedAt_idx" ON "documents"("archivedAt");
