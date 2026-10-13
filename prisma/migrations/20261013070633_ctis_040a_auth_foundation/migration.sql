-- Additive authentication foundation. Existing users remain valid with a null password hash
-- until credentials are provisioned through the approved authentication flow.
ALTER TABLE "users"
ADD COLUMN "passwordHash" TEXT,
ADD COLUMN "sessionVersion" INTEGER NOT NULL DEFAULT 0;
