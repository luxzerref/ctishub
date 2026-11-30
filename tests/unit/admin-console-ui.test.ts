import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { AdminConsole } from "@/components/admin/admin-console";

type AdminProps = Parameters<typeof AdminConsole>[0];

const restricted: AdminProps = {
  currentUserId: "operator-qa",
  canMasterData: false,
  canUsers: false,
  canRoles: false,
  canAudit: false,
  canHermesLink: false,
  canImportStakeholders: false,
  canImportActivities: false,
  canImportVmAssets: false,
};

function renderAdmin(overrides: Partial<AdminProps> = {}) {
  return renderToStaticMarkup(createElement(AdminConsole, { ...restricted, ...overrides }));
}

describe("JUSTCTIS Administration UI permission smoke checks", () => {
  it("renders page identity without unauthorized management or Hermes links", () => {
    const html = renderAdmin();
    expect(html).toContain("CTIS ADMINISTRATION");
    expect(html).toContain('class="hero section-hero"');
    expect(html).toContain("<h1>Administrasi</h1>");
    expect(html).toContain('aria-label="Menu administrasi"');
    expect(html).toContain("Tidak ada submenu Administrasi");
    for (const name of [
      "Master Data", "Role &amp; Permission", "Audit Log", "Migrasi Excel",
      "Manajemen Pengguna", "Master Data — Sektor", "Integrasi Hermes",
      "Buka Hermes Telegram",
    ]) expect(html).not.toContain(name);
  });

  it("shows only Audit Log for QA Auditor without the Hermes link", () => {
    const html = renderAdmin({ canAudit: true });
    expect(html).toContain("Audit Log");
    expect(html).toContain("Audit Administrasi");
    expect(html).not.toContain("Integrasi Hermes");
    expect(html).not.toContain("Buka Hermes Telegram");
    expect(html).not.toContain("Tambah Sektor");
    expect(html).not.toContain("Tambah Pengguna");
    expect(html).not.toContain("Tambah Role");
  });

  it("shows Hermes tab only to users with integrations:hermes:link", () => {
    const html = renderAdmin({ canHermesLink: true });
    expect(html).toContain("Integrasi Hermes");
    expect(html).toContain("Buka Hermes Telegram");
    expect(html).not.toContain("Audit Administrasi");
    expect(html).not.toContain("Master Data — Sektor");
  });

  it("shows permitted sections and focused Master Data subtabs for an authorized admin", () => {
    const html = renderAdmin({
      canMasterData: true,
      canUsers: true,
      canRoles: true,
      canAudit: true,
      canHermesLink: true,
      canImportStakeholders: true,
      canImportActivities: true,
      canImportVmAssets: true,
    });
    for (const item of ["Master Data", "Pengguna", "Role &amp; Permission",
      "Audit Log", "Migrasi Excel", "Integrasi"]) expect(html).toContain(item);
    expect(html).toContain('aria-label="Kelompok Master Data"');
    expect(html).toContain("Sektor");
    expect(html).not.toContain("Pilih kelompok");
    expect(html).not.toContain("Pilihan Formulir");
    expect(html).not.toContain("admin-master-reference-label");
    for (const category of ["Jenis Organisasi", "Kepemilikan", "Subsektor Kegiatan", "Pembina Sektor", "Labeling CTIS", "Jenis Kegiatan", "Lingkungan VM", "Sistem Operasi VM", "Hypervisor"]) {
      expect(html).toContain(category);
    }
    expect(html).toContain("Master Data — Sektor");
    expect(html).toContain("Tambah Sektor");
    expect(html).toContain("Memuat sektor");
    // Reference options load only when their subtab is selected; avoid two
    // large tables and unnecessary API requests on initial page load.
    expect(html).not.toContain("Master Data — Pilihan Formulir");
    expect(html).not.toContain("Tambah Pilihan");
  });

  it("renders a users-only management view without exposing role editor or master data controls", () => {
    const html = renderAdmin({ canUsers: true });
    expect(html).toContain("Manajemen Pengguna");
    expect(html).toContain("Tambah Pengguna");
    expect(html).not.toContain("Tambah Role");
    expect(html).not.toContain("Tambah Sektor");
    expect(html).not.toContain("Audit Administrasi");
  });

  it("renders the role/permission editor only for administrators granted manage-roles", () => {
    const html = renderAdmin({ canRoles: true });
    expect(html).toContain("Role &amp; Permission");
    expect(html).toContain("Tambah Role");
    expect(html).toContain("Role sistem dilindungi");
    expect(html).not.toContain("Tambah Pengguna");
    expect(html).not.toContain("Tambah Sektor");
  });

  it("keeps the audit view separate from editing privileges", () => {
    const html = renderAdmin({ canAudit: true });
    expect(html).toContain("Audit Administrasi");
    expect(html).toContain("Muat ulang");
    expect(html).not.toContain("Tambah Pengguna");
    expect(html).not.toContain("Tambah Role");
  });

  it("hides migration when no import permission is present", () => {
    const html = renderAdmin({ canMasterData: true, canUsers: true });
    expect(html).not.toContain("Migrasi Excel");
  });

  it("shows the migration center only with module-specific access", () => {
    const html = renderAdmin({ canImportActivities: true });
    expect(html).toContain("Migrasi Excel");
    expect(html).toContain("Migrasi Spreadsheet");
    expect(html).toContain("Impor Kegiatan CTIS");
    expect(html).toContain("Unduh template XLSX");
    expect(html).not.toContain("Impor Inventaris VM");
  });
});
