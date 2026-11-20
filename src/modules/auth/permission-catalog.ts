/** Canonical permissions registered by the existing local grant-management tool. */
export const administrationPermissionCatalog = [
  { code: "administration:read", name: "Buka Administrasi" },
  { code: "administration:manage-master-data", name: "Kelola Master Data" },
  { code: "administration:manage-users", name: "Kelola Pengguna" },
  { code: "administration:manage-roles", name: "Kelola Role dan Permission" },
  { code: "administration:audit-read", name: "Lihat Audit Administrasi" },
] as const;

export const businessPermissionCatalog = [
  { code: "dashboard:read", name: "Lihat Dashboard" },
  { code: "stakeholders:read", name: "Lihat Stakeholder" },
  { code: "stakeholders:create", name: "Tambah Stakeholder" },
  { code: "stakeholders:update", name: "Ubah Stakeholder" },
  { code: "stakeholders:archive", name: "Arsipkan Stakeholder" },
  { code: "stakeholders:restore", name: "Pulihkan Stakeholder" },
  { code: "stakeholders:import", name: "Impor Stakeholder" },
  { code: "stakeholder-nda:read", name: "Lihat NDA" },
  { code: "stakeholder-nda:create", name: "Tambah NDA" },
  { code: "stakeholder-nda:update", name: "Ubah NDA" },
  { code: "stakeholder-ip:read", name: "Lihat IP Stakeholder" },
  { code: "stakeholder-ip:create", name: "Tambah IP Stakeholder" },
  { code: "stakeholder-ip:update", name: "Ubah IP Stakeholder" },
  { code: "stakeholder-csirt:read", name: "Lihat CSIRT" },
  { code: "stakeholder-csirt:update", name: "Ubah CSIRT" },
  { code: "stakeholder-activity:read", name: "Lihat Aktivitas Stakeholder" },
  { code: "activities:read", name: "Lihat Kegiatan" },
  { code: "activities:import", name: "Impor Data Kegiatan" },
  { code: "activities:create", name: "Tambah Kegiatan" },
  { code: "activities:update", name: "Ubah Kegiatan" },
  { code: "activities:archive", name: "Arsipkan Kegiatan" },
  { code: "activities:restore", name: "Pulihkan Kegiatan" },
  { code: "infrastructure:read", name: "Lihat Infrastruktur" },
  { code: "vm-assets:read", name: "Lihat Inventaris VM" },
  { code: "vm-assets:import", name: "Impor Inventaris VM" },
  { code: "vm-assets:create", name: "Tambah VM" },
  { code: "vm-assets:update", name: "Ubah VM" },
  { code: "vm-assets:archive", name: "Arsipkan VM" },
  { code: "vm-assets:restore", name: "Pulihkan VM" },
  { code: "vm-credentials:read", name: "Lihat Metadata Kredensial" },
  { code: "vm-credentials:set", name: "Kelola Kredensial VM" },
  { code: "documents:read", name: "Lihat Dokumen" },
  { code: "finance:read", name: "Lihat Keuangan" },
  { code: "reports:read", name: "Lihat Laporan" },
] as const;

/** Referenced by the Administration page and Hermes account-link routes. */
export const integrationPermissionCatalog = [
  { code: "integrations:hermes:link", name: "Hubungkan Akun Hermes Telegram" },
] as const;

/** QA-only full catalog; creating a catalog entry never implies a role grant. */
export const supportedPermissionCatalog = [
  ...administrationPermissionCatalog,
  ...businessPermissionCatalog,
  ...integrationPermissionCatalog,
] as const;
