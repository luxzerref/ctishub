-- Additive Stakeholder detail, document metadata, whitelist history, and demo data support.
-- This migration does not create user accounts, permissions, or external integrations.

ALTER TABLE "stakeholders"
ADD COLUMN "archivedAt" TIMESTAMPTZ(6),
ADD COLUMN "implementedAt" DATE,
ADD COLUMN "isDemo" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "picName" TEXT,
ADD COLUMN "submittedAt" DATE;

ALTER TABLE "stakeholder_milestones"
ADD COLUMN "isDemo" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "stakeholder_ndas" (
    "id" TEXT NOT NULL,
    "stakeholderId" TEXT NOT NULL,
    "ndaNumber" TEXT NOT NULL,
    "signedAt" DATE,
    "effectiveAt" DATE,
    "expiresAt" DATE,
    "status" TEXT NOT NULL DEFAULT 'recorded',
    "classification" TEXT,
    "ownerName" TEXT,
    "documentReference" TEXT,
    "notes" TEXT,
    "previousAgreementId" TEXT,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "stakeholder_ndas_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "stakeholder_nda_approvals" (
    "id" TEXT NOT NULL,
    "ndaId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "decision" TEXT NOT NULL,
    "reviewerId" TEXT,
    "comment" TEXT,
    "decidedAt" TIMESTAMPTZ(6),
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "stakeholder_nda_approvals_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "stakeholder_ip_assets" (
    "id" TEXT NOT NULL,
    "stakeholderId" TEXT NOT NULL,
    "ipCidr" TEXT NOT NULL,
    "domainName" TEXT,
    "label" TEXT NOT NULL,
    "environment" TEXT,
    "verifiedAt" TIMESTAMPTZ(6),
    "classification" TEXT,
    "notes" TEXT,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "stakeholder_ip_assets_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "stakeholder_whitelist_requests" (
    "id" TEXT NOT NULL,
    "ipAssetId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "purpose" TEXT,
    "requestedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMPTZ(6),
    "validFrom" TIMESTAMPTZ(6),
    "validUntil" TIMESTAMPTZ(6),
    "reviewerId" TEXT,
    "decisionNote" TEXT,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "stakeholder_whitelist_requests_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "stakeholder_csirts" (
    "id" TEXT NOT NULL,
    "stakeholderId" TEXT NOT NULL,
    "teamName" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'unverified',
    "contactName" TEXT,
    "contactEmail" TEXT,
    "website" TEXT,
    "lastVerifiedAt" TIMESTAMPTZ(6),
    "notes" TEXT,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "stakeholder_csirts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "stakeholder_activities" (
    "id" TEXT NOT NULL,
    "stakeholderId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "actorLabel" TEXT,
    "details" JSONB,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "stakeholder_activities_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "stakeholder_ndas_stakeholderId_expiresAt_idx" ON "stakeholder_ndas"("stakeholderId", "expiresAt");
CREATE UNIQUE INDEX "stakeholder_ndas_stakeholderId_ndaNumber_key" ON "stakeholder_ndas"("stakeholderId", "ndaNumber");
CREATE INDEX "stakeholder_nda_approvals_ndaId_createdAt_idx" ON "stakeholder_nda_approvals"("ndaId", "createdAt");
CREATE INDEX "stakeholder_ip_assets_stakeholderId_createdAt_idx" ON "stakeholder_ip_assets"("stakeholderId", "createdAt");
CREATE UNIQUE INDEX "stakeholder_ip_assets_stakeholderId_ipCidr_key" ON "stakeholder_ip_assets"("stakeholderId", "ipCidr");
CREATE INDEX "stakeholder_whitelist_requests_ipAssetId_createdAt_idx" ON "stakeholder_whitelist_requests"("ipAssetId", "createdAt");
CREATE INDEX "stakeholder_whitelist_requests_status_validUntil_idx" ON "stakeholder_whitelist_requests"("status", "validUntil");
CREATE UNIQUE INDEX "stakeholder_csirts_stakeholderId_key" ON "stakeholder_csirts"("stakeholderId");
CREATE INDEX "stakeholder_activities_stakeholderId_createdAt_idx" ON "stakeholder_activities"("stakeholderId", "createdAt");

ALTER TABLE "stakeholder_ndas"
ADD CONSTRAINT "stakeholder_ndas_stakeholderId_fkey"
FOREIGN KEY ("stakeholderId") REFERENCES "stakeholders"("id") ON DELETE CASCADE ON UPDATE CASCADE,
ADD CONSTRAINT "stakeholder_ndas_previousAgreementId_fkey"
FOREIGN KEY ("previousAgreementId") REFERENCES "stakeholder_ndas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "stakeholder_nda_approvals"
ADD CONSTRAINT "stakeholder_nda_approvals_ndaId_fkey"
FOREIGN KEY ("ndaId") REFERENCES "stakeholder_ndas"("id") ON DELETE CASCADE ON UPDATE CASCADE,
ADD CONSTRAINT "stakeholder_nda_approvals_reviewerId_fkey"
FOREIGN KEY ("reviewerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "stakeholder_ip_assets"
ADD CONSTRAINT "stakeholder_ip_assets_stakeholderId_fkey"
FOREIGN KEY ("stakeholderId") REFERENCES "stakeholders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "stakeholder_whitelist_requests"
ADD CONSTRAINT "stakeholder_whitelist_requests_ipAssetId_fkey"
FOREIGN KEY ("ipAssetId") REFERENCES "stakeholder_ip_assets"("id") ON DELETE CASCADE ON UPDATE CASCADE,
ADD CONSTRAINT "stakeholder_whitelist_requests_reviewerId_fkey"
FOREIGN KEY ("reviewerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "stakeholder_csirts"
ADD CONSTRAINT "stakeholder_csirts_stakeholderId_fkey"
FOREIGN KEY ("stakeholderId") REFERENCES "stakeholders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "stakeholder_activities"
ADD CONSTRAINT "stakeholder_activities_stakeholderId_fkey"
FOREIGN KEY ("stakeholderId") REFERENCES "stakeholders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
