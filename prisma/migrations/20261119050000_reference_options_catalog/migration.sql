-- Additive catalogue for administrator-managed dropdown values.
-- No existing operational records or permissions are modified.
CREATE TABLE "reference_options" (
  "id" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "description" TEXT,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "reference_options_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "reference_options_category_code_key"
  ON "reference_options"("category", "code");

CREATE INDEX "reference_options_category_isActive_sortOrder_idx"
  ON "reference_options"("category", "isActive", "sortOrder");

-- Preserve the existing application codes and seed safe starter choices.
-- Built-in option codes remain immutable; labels can be renamed or deactivated.
INSERT INTO "reference_options" (
  "id", "category", "code", "label", "description", "sortOrder", "isActive"
)
SELECT
  'ref_' || md5(valueset.category || ':' || valueset.code),
  valueset.category, valueset.code, valueset.label, NULL,
  valueset.sort_order, true
FROM (VALUES
  ('organization_type','organization','Organisasi (umum)',0),
  ('organization_type','GOVERNMENT','Instansi Pemerintah',10),
  ('organization_type','REGIONAL_GOVERNMENT','Pemerintah Daerah',20),
  ('organization_type','HOSPITAL','Rumah Sakit',30),
  ('organization_type','STATE_ENTERPRISE','BUMN / BUMD',40),
  ('organization_type','PRIVATE_COMPANY','Perusahaan Swasta',50),
  ('organization_type','UNIVERSITY','Perguruan Tinggi',60),
  ('organization_type','NON_PROFIT','Lembaga Nirlaba',70),
  ('organization_type','OTHER','Lainnya',80),
  ('activity_type','BIMTEK','Bimbingan Teknis',10),
  ('activity_type','RAPAT_KOORDINASI','Rapat Koordinasi',20),
  ('activity_type','ASISTENSI','Asistensi',30),
  ('activity_type','ONBOARDING','Onboarding',40),
  ('activity_type','EVALUASI','Evaluasi',50),
  ('activity_type','SOSIALISASI','Sosialisasi',60),
  ('activity_type','LAINNYA','Lainnya',70),
  ('vm_environment','PRODUCTION','Production',10),
  ('vm_environment','STAGING','Staging',20),
  ('vm_environment','DEVELOPMENT','Development',30),
  ('vm_environment','TESTING','Testing',40),
  ('vm_environment','LAB','Laboratorium',50),
  ('vm_operating_system','LINUX','Linux',10),
  ('vm_operating_system','WINDOWS_SERVER','Windows Server',20),
  ('vm_operating_system','WINDOWS_CLIENT','Windows Desktop',30),
  ('vm_operating_system','FREEBSD','FreeBSD',40),
  ('vm_operating_system','OTHER','Lainnya',50),
  ('vm_hypervisor','VMWARE','VMware',10),
  ('vm_hypervisor','PROXMOX','Proxmox VE',20),
  ('vm_hypervisor','HYPERV','Microsoft Hyper-V',30),
  ('vm_hypervisor','KVM','KVM / QEMU',40),
  ('vm_hypervisor','VIRTUALBOX','VirtualBox',50),
  ('vm_hypervisor','OTHER','Lainnya',60)
) AS valueset(category, code, label, sort_order)
ON CONFLICT ("category", "code") DO NOTHING;
