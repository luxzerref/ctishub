-- Add operational activities independently from stakeholder activity history and audit logs.
-- This migration does not create users, permissions, or business data.
CREATE TABLE "ctis_activities" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "activityType" TEXT NOT NULL,
    "description" TEXT,
    "startsAt" TIMESTAMPTZ(6) NOT NULL,
    "endsAt" TIMESTAMPTZ(6) NOT NULL,
    "picName" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "location" TEXT,
    "meetingUrl" TEXT,
    "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
    "resultNotes" TEXT,
    "archivedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "ctis_activities_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ctis_activity_stakeholders" (
    "activityId" TEXT NOT NULL,
    "stakeholderId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ctis_activity_stakeholders_pkey" PRIMARY KEY ("activityId", "stakeholderId")
);

CREATE INDEX "ctis_activities_startsAt_endsAt_idx" ON "ctis_activities"("startsAt", "endsAt");
CREATE INDEX "ctis_activities_status_startsAt_idx" ON "ctis_activities"("status", "startsAt");
CREATE INDEX "ctis_activities_archivedAt_startsAt_idx" ON "ctis_activities"("archivedAt", "startsAt");
CREATE INDEX "ctis_activity_stakeholders_stakeholderId_activityId_idx"
    ON "ctis_activity_stakeholders"("stakeholderId", "activityId");

ALTER TABLE "ctis_activity_stakeholders"
ADD CONSTRAINT "ctis_activity_stakeholders_activityId_fkey"
FOREIGN KEY ("activityId") REFERENCES "ctis_activities"("id") ON DELETE CASCADE ON UPDATE CASCADE,
ADD CONSTRAINT "ctis_activity_stakeholders_stakeholderId_fkey"
FOREIGN KEY ("stakeholderId") REFERENCES "stakeholders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
