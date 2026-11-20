"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import { AdminTableToolbar, compareAdminText, selectAdminTableRows, type AdminTableDirection } from "@/components/admin/admin-table-tools";

import { ReferenceManagement } from "@/components/admin/reference-management";
import { RoleManagement } from "@/components/admin/role-management";
import { SectorManagement, apiRequest } from "@/components/admin/sector-management";
import { UserManagement } from "@/components/admin/user-management";
import { SpreadsheetMigrationCenter } from "@/components/admin/spreadsheet-migration-center";
import { Icon, type IconName } from "@/components/ui/icon";

type Section = "sectors" | "users" | "roles" | "audit" | "imports" | "integrations";
const adminSectionIcons: Record<Section, IconName> = {
  sectors: "layers",
  users: "users",
  roles: "shield",
  audit: "file",
  imports: "grid",
  integrations: "settings",
};
type AuditRecord = {
  id: string; action: string; entityType: string; entityId: string; createdAt: string;
  actor: { fullName: string; email: string } | null;
};

function AuditManagement() {
  const [records, setRecords] = useState<AuditRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [entityFilter, setEntityFilter] = useState("all");
  const [sort, setSort] = useState("date");
  const [direction, setDirection] = useState<AdminTableDirection>("desc");

  const entityFilters = useMemo(() => [
    { value: "all", label: "Semua entitas" },
    ...Array.from(new Set(records.map((entry) => entry.entityType))).sort(compareAdminText)
      .map((value) => ({ value, label: value.replaceAll("_", " ") })),
  ], [records]);

  const visibleRecords = useMemo(() => selectAdminTableRows(records, {
    search,
    searchText: (entry) => [
      entry.action, entry.entityType, entry.entityId,
      entry.actor?.fullName ?? "", entry.actor?.email ?? "",
    ].join(" "),
    filter: entityFilter,
    matchesFilter: (entry, filter) => filter === "all" || entry.entityType === filter,
    sort, direction,
    comparators: {
      date: (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
      actor: (a, b) => compareAdminText(a.actor?.fullName ?? "", b.actor?.fullName ?? ""),
      action: (a, b) => compareAdminText(a.action, b.action),
      entity: (a, b) => compareAdminText(a.entityType, b.entityType),
    },
  }), [records, search, entityFilter, sort, direction]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRecords(await apiRequest<AuditRecord[]>("/api/v1/admin/audit"));
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "LOAD_FAILED");
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  return (
    <section aria-labelledby="admin-audit-title" className="panel admin-panel">
      <div className="panel-head">
        <div>
          <h2 id="admin-audit-title">Audit Administrasi</h2>
          <p>100 aktivitas terbaru terkait sektor, pengguna, dan role.</p>
        </div>
        <button className="action-button secondary" onClick={() => void load()} type="button">Muat ulang</button>
      </div>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {!loading ? (
        <AdminTableToolbar
          title="audit log"
          search={search}
          onSearch={setSearch}
          filter={entityFilter}
          onFilter={setEntityFilter}
          filters={entityFilters}
          sort={sort}
          onSort={setSort}
          sorts={[
            { value: "date", label: "Waktu" },
            { value: "actor", label: "Aktor" },
            { value: "action", label: "Tindakan" },
            { value: "entity", label: "Entitas" },
          ]}
          direction={direction}
          onDirection={setDirection}
          total={records.length}
          visible={visibleRecords.length}
        />
      ) : null}
      {loading ? <p>Memuat audit...</p> : (
        <div className="table-wrap admin-table-wrap">
          <table className="data-table admin-table admin-table-audit">
            <thead><tr><th scope="col">Waktu (WIB)</th><th scope="col">Aktor</th>
              <th scope="col">Tindakan</th><th scope="col">Entitas</th></tr></thead>
            <tbody>
              {visibleRecords.map((entry) => (
                <tr key={entry.id}>
                  <td>{new Intl.DateTimeFormat("id-ID", {
                    dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta",
                  }).format(new Date(entry.createdAt))}</td>
                  <td>{entry.actor?.fullName ?? "Operator"}<small className="admin-description">{entry.actor?.email}</small></td>
                  <td>{entry.action}</td>
                  <td>{entry.entityType}</td>
                </tr>
              ))}
              {!visibleRecords.length ? <tr><td className="admin-empty-state" colSpan={4}>{records.length ? "Tidak ada catatan yang cocok dengan pencarian atau filter." : "Belum ada catatan administrasi."}</td></tr> : null}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function AdminConsole({
  currentUserId, canMasterData, canUsers, canRoles, canAudit, canHermesLink,
  canImportStakeholders, canImportActivities, canImportVmAssets,
}: {
  currentUserId: string; canMasterData: boolean; canUsers: boolean;
  canRoles: boolean; canAudit: boolean; canHermesLink: boolean;
  canImportStakeholders: boolean; canImportActivities: boolean; canImportVmAssets: boolean;
}) {
  const available: Array<{ id: Section; name: string; description: string }> = [
    ...(canMasterData ? [{ id: "sectors" as const, name: "Master Data", description: "Sektor dan pilihan formulir" }] : []),
    ...(canUsers ? [{ id: "users" as const, name: "Pengguna", description: "Akun dan aktivasi" }] : []),
    ...(canRoles ? [{ id: "roles" as const, name: "Role & Permission", description: "Akses modul" }] : []),
    ...(canAudit ? [{ id: "audit" as const, name: "Audit Log", description: "Jejak perubahan" }] : []),
    ...(canImportStakeholders || canImportActivities || canImportVmAssets ? [{
      id: "imports" as const, name: "Migrasi Excel", description: "Template, preview dan impor",
    }] : []),
    ...(canHermesLink ? [{ id: "integrations" as const, name: "Integrasi", description: "Hermes Telegram" }] : []),
  ];
  const [section, setSection] = useState<Section>(available[0]?.id ?? "audit");
  const [masterSection, setMasterSection] = useState<"sectors" | "references">("sectors");

  return (
    <div className="admin-console">
      <section className="section-heading">
        <div>
          <div className="crumb">CTIS / ADMINISTRATION</div>
          <h1>Administrasi</h1>
          <p>Kelola referensi data, identitas pengguna, hak akses, dan integrasi JUSTCTIS HUB.</p>
        </div>
      </section>
      <nav aria-label="Menu administrasi" className="admin-menu">
        {available.map((item) => (
          <button
            aria-pressed={section === item.id}
            className={section === item.id ? "admin-menu-item active" : "admin-menu-item"}
            key={item.id}
            onClick={() => setSection(item.id)}
            type="button"
          >
            <Icon name={adminSectionIcons[item.id]} />
            <span className="admin-menu-copy">
              <strong>{item.name}</strong><small>{item.description}</small>
            </span>
          </button>
        ))}
      </nav>
      {!available.length ? <p className="admin-hint" role="status">Tidak ada submenu Administrasi yang tersedia untuk akun ini.</p> : null}
      {section === "sectors" && canMasterData ? (
        <div className="admin-master-workspace">
          <div aria-label="Kelompok Master Data" className="admin-master-switch" role="group">
            <span>Pilih kelompok</span>
            <button
              aria-pressed={masterSection === "sectors"}
              className={masterSection === "sectors" ? "admin-master-tab active" : "admin-master-tab"}
              onClick={() => setMasterSection("sectors")}
              type="button"
            >
              Sektor
            </button>
            <button
              aria-pressed={masterSection === "references"}
              className={masterSection === "references" ? "admin-master-tab active" : "admin-master-tab"}
              onClick={() => setMasterSection("references")}
              type="button"
            >
              Pilihan Formulir
            </button>
          </div>
          {masterSection === "sectors" ? <SectorManagement /> : <ReferenceManagement />}
        </div>
      ) : null}
      {section === "users" && canUsers ? <UserManagement currentUserId={currentUserId} /> : null}
      {section === "roles" && canRoles ? <RoleManagement /> : null}
      {section === "audit" && canAudit ? <AuditManagement /> : null}
      {section === "imports" ? (
        <SpreadsheetMigrationCenter
          canStakeholders={canImportStakeholders}
          canActivities={canImportActivities}
          canVmAssets={canImportVmAssets}
        />
      ) : null}
      {section === "integrations" && canHermesLink ? (
        <section className="panel admin-panel">
          <div className="panel-head">
            <div>
              <h2>Integrasi Hermes</h2>
              <p>Pengelolaan tautan identitas Telegram dan integrasi CTIS.</p>
            </div>
            <Link className="action-button secondary" href="/admin/integrations/hermes">
              Buka Hermes Telegram
            </Link>
          </div>
        </section>
      ) : null}
    </div>
  );
}
