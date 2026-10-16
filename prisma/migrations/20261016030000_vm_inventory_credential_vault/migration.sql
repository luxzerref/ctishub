-- Add VM inventory and encrypted credential storage without modifying existing tables.
CREATE TABLE "vm_assets" (
    "id" TEXT NOT NULL,
    "assetCode" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "hostname" TEXT,
    "ipAddress" TEXT,
    "username" TEXT,
    "operatingSystem" TEXT,
    "hypervisor" TEXT,
    "environment" TEXT,
    "vCPU" INTEGER,
    "ramGB" DECIMAL(10,2),
    "storageGB" DECIMAL(10,2),
    "status" TEXT NOT NULL DEFAULT 'active',
    "notes" TEXT,
    "location" TEXT,
    "owner" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    "archivedAt" TIMESTAMPTZ(6),
    CONSTRAINT "vm_assets_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "vm_assets_vCPU_check" CHECK ("vCPU" IS NULL OR "vCPU" > 0),
    CONSTRAINT "vm_assets_ramGB_check" CHECK ("ramGB" IS NULL OR "ramGB" > 0),
    CONSTRAINT "vm_assets_storageGB_check" CHECK ("storageGB" IS NULL OR "storageGB" > 0)
);

CREATE TABLE "vm_credentials" (
    "id" TEXT NOT NULL,
    "vmAssetId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "username" TEXT,
    "encryptedPassword" BYTEA NOT NULL,
    "passwordNonce" BYTEA NOT NULL,
    "passwordAuthTag" BYTEA NOT NULL,
    "wrappedDek" BYTEA NOT NULL,
    "wrapNonce" BYTEA NOT NULL,
    "wrapAuthTag" BYTEA NOT NULL,
    "keyVersion" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "vm_credentials_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "vm_credentials_keyVersion_check" CHECK ("keyVersion" > 0),
    CONSTRAINT "vm_credentials_ciphertext_check" CHECK (octet_length("encryptedPassword") BETWEEN 1 AND 4096),
    CONSTRAINT "vm_credentials_passwordNonce_check" CHECK (octet_length("passwordNonce") = 12),
    CONSTRAINT "vm_credentials_passwordAuthTag_check" CHECK (octet_length("passwordAuthTag") = 16),
    CONSTRAINT "vm_credentials_wrappedDek_check" CHECK (octet_length("wrappedDek") = 32),
    CONSTRAINT "vm_credentials_wrapNonce_check" CHECK (octet_length("wrapNonce") = 12),
    CONSTRAINT "vm_credentials_wrapAuthTag_check" CHECK (octet_length("wrapAuthTag") = 16)
);

CREATE UNIQUE INDEX "vm_assets_assetCode_key" ON "vm_assets"("assetCode");
CREATE INDEX "vm_assets_status_archivedAt_idx" ON "vm_assets"("status", "archivedAt");
CREATE INDEX "vm_assets_environment_archivedAt_idx" ON "vm_assets"("environment", "archivedAt");
CREATE UNIQUE INDEX "vm_credentials_vmAssetId_label_key" ON "vm_credentials"("vmAssetId", "label");
CREATE INDEX "vm_credentials_vmAssetId_createdAt_idx" ON "vm_credentials"("vmAssetId", "createdAt");

ALTER TABLE "vm_credentials"
ADD CONSTRAINT "vm_credentials_vmAssetId_fkey"
FOREIGN KEY ("vmAssetId") REFERENCES "vm_assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
