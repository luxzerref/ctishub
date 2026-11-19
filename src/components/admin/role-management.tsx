"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";

import { AdminTableToolbar, adminStatusFilters, compareAdminText, matchesAdminStatus, selectAdminTableRows, type AdminTableDirection } from "@/components/admin/admin-table-tools";

import { apiRequest } from "@/components/admin/sector-management";

type Permission = { id: string; code: string; name: string; module: string | null };
type Role = {
  id: string; code: string; name: string; description: string | null; isActive: boolean;
  permissions: Array<{ permissionId: string }>; _count: { users: number };
};
type RoleData = { roles: Role[]; permissions: Permission[] };

export function RoleManagement() {
  const [data, setData] = useState<RoleData>({ roles: [], permissions: [] });
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [code, setCode] = useState("custom:");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [permissionIds, setPermissionIds] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sort, setSort] = useState("name");
  const [direction, setDirection] = useState<AdminTableDirection>("asc");

  const visibleRoles = useMemo(() => selectAdminTableRows(data.roles, {
    search,
    searchText: (role) => [role.code, role.name, role.description ?? ""].join(" "),
    filter: statusFilter,
    matchesFilter: (role, filter) => matchesAdminStatus(role.isActive, filter),
    sort, direction,
    comparators: {
      name: (a, b) => compareAdminText(a.name, b.name),
      code: (a, b) => compareAdminText(a.code, b.code),
      users: (a, b) => a._count.users - b._count.users,
      permissions: (a, b) => a.permissions.length - b.permissions.length,
      status: (a, b) => Number(a.isActive) - Number(b.isActive),
    },
  }), [data.roles, search, statusFilter, sort, direction]);


  const load = useCallback(async () => {
    try {
      setData(await apiRequest<RoleData>("/api/v1/admin/roles"));
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "LOAD_FAILED");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  function resetForm() {
    setCreating(false); setEditing(null); setCode("custom:"); setName("");
    setDescription(""); setPermissionIds([]);
  }

  function edit(role: Role) {
    setEditing(role.id); setCreating(false); setCode(role.code); setName(role.name);
    setDescription(role.description ?? "");
    setPermissionIds(role.permissions.map((item) => item.permissionId));
    setFeedback("");
  }

  function selectPermission(id: string, checked: boolean) {
    setPermissionIds((current) => checked ? [...current, id] : current.filter((value) => value !== id));
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError(""); setFeedback("");
    try {
      const payload = { name, description: description || null, permission_ids: permissionIds };
      if (editing) {
        await apiRequest("/api/v1/admin/roles/" + encodeURIComponent(editing), "PATCH", payload);
      } else {
        await apiRequest("/api/v1/admin/roles", "POST", { ...payload, code });
      }
      resetForm(); setFeedback("Role dan permission berhasil disimpan.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "SAVE_FAILED");
    } finally { setBusy(false); }
  }

  async function toggle(role: Role) {
    if (!window.confirm((role.isActive ? "Nonaktifkan" : "Aktifkan") + " role " + role.name + "?")) return;
    setBusy(true); setError(""); setFeedback("");
    try {
      await apiRequest("/api/v1/admin/roles/" + encodeURIComponent(role.id), "PATCH", {
        is_active: !role.isActive,
      });
      setFeedback("Status role berhasil diperbarui.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "SAVE_FAILED");
    } finally { setBusy(false); }
  }

  return (
    <section aria-labelledby="role-management-title" className="panel admin-panel">
      <div className="panel-head">
        <div>
          <h2 id="role-management-title">Role &amp; Permission</h2>
          <p>Role sistem dilindungi. Buat role dengan awalan kode <code>custom:</code>, lalu pilih permission yang diperlukan.</p>
        </div>
        <button className="action-button" onClick={() => {
          if (creating) resetForm(); else { resetForm(); setCreating(true); }
        }} type="button">{creating ? "Batal" : "+ Tambah Role"}</button>
      </div>
      {error ? <p className="form-error" role="alert">Kesalahan: {error}</p> : null}
      {feedback ? <p className="admin-feedback" role="status">{feedback}</p> : null}
      {creating || editing ? (
        <form className="form-grid admin-edit-form" onSubmit={(event) => void save(event)}>
          <label className="field">Kode role
            <input disabled={Boolean(editing)} maxLength={64} onChange={(event) => setCode(event.target.value.toLowerCase())}
              required value={code} placeholder="custom:cti_analyst" />
          </label>
          <label className="field">Nama role
            <input maxLength={120} onChange={(event) => setName(event.target.value)} required value={name} />
          </label>
          <label className="field">Deskripsi
            <textarea maxLength={1000} onChange={(event) => setDescription(event.target.value)} value={description} />
          </label>
          <fieldset className="admin-checklist">
            <legend>Permission yang diberikan</legend>
            <p>Pilih sesuai kebutuhan operasional. Perubahan hak akses akan memutus sesi lama pengguna role ini.</p>
            <div className="admin-check-grid">
              {data.permissions.map((permission) => (
                <label key={permission.id}>
                  <input checked={permissionIds.includes(permission.id)} onChange={(event) =>
                    selectPermission(permission.id, event.target.checked)} type="checkbox" />
                  <span><strong>{permission.code}</strong><small>{permission.name}</small></span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="form-actions">
            <button className="action-button secondary" onClick={resetForm} type="button">Batal</button>
            <button className="action-button" disabled={busy} type="submit">{busy ? "Menyimpan..." : "Simpan role"}</button>
          </div>
        </form>
      ) : null}
      {!loading ? (
        <AdminTableToolbar
          title="role"
          search={search}
          onSearch={setSearch}
          filter={statusFilter}
          onFilter={setStatusFilter}
          filters={adminStatusFilters}
          sort={sort}
          onSort={setSort}
          sorts={[
            { value: "name", label: "Nama role" },
            { value: "code", label: "Kode role" },
            { value: "users", label: "Jumlah pengguna" },
            { value: "permissions", label: "Jumlah permission" },
            { value: "status", label: "Status" },
          ]}
          direction={direction}
          onDirection={setDirection}
          total={data.roles.length}
          visible={visibleRoles.length}
        />
      ) : null}
      {loading ? <p>Memuat role...</p> : (
        <div className="table-wrap admin-table-wrap">
          <table className="data-table admin-table admin-table-roles">
            <thead><tr><th scope="col">Kode / Role</th><th scope="col">Pengguna</th><th scope="col">Permission</th>
              <th scope="col">Status</th><th scope="col">Tindakan</th></tr></thead>
            <tbody>
              {visibleRoles.map((role) => (
                <tr key={role.id}>
                  <td><strong>{role.name}</strong><small className="admin-description">{role.code}</small></td>
                  <td>{role._count.users}</td>
                  <td>{role.permissions.length}</td>
                  <td><span className={role.isActive ? "admin-status admin-status-active" : "admin-status"}>{role.isActive ? "Aktif" : "Nonaktif"}</span></td>
                  <td className="admin-actions">
                    {role.code.startsWith("system:") ? <span>Role sistem (terkunci)</span> : (
                      <>
                        <button className="action-button secondary" onClick={() => edit(role)} type="button">Edit</button>
                        <button className="action-button secondary" disabled={busy} onClick={() => void toggle(role)} type="button">
                          {role.isActive ? "Nonaktifkan" : "Aktifkan"}
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
              {!visibleRoles.length ? <tr><td className="admin-empty-state" colSpan={5}>{data.roles.length ? "Tidak ada role sesuai pencarian atau filter." : "Belum ada role."}</td></tr> : null}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
