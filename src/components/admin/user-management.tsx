"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";

import { AdminTableToolbar, adminStatusFilters, compareAdminText, matchesAdminStatus, selectAdminTableRows, type AdminTableDirection } from "@/components/admin/admin-table-tools";

import { apiRequest } from "@/components/admin/sector-management";

type RoleOption = { id: string; code: string; name: string };
type ManagedUser = {
  id: string; email: string; fullName: string; isActive: boolean; createdAt: string;
  roles: Array<{ roleId: string; role: { code: string; name: string } }>;
};
type UserData = { users: ManagedUser[]; assignable_roles: RoleOption[] };

export function UserManagement({ currentUserId }: { currentUserId: string }) {
  const [data, setData] = useState<UserData>({ users: [], assignable_roles: [] });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [roleIds, setRoleIds] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sort, setSort] = useState("name");
  const [direction, setDirection] = useState<AdminTableDirection>("asc");

  const visibleUsers = useMemo(() => selectAdminTableRows(data.users, {
    search,
    searchText: (user) => [user.fullName, user.email, ...user.roles.map((item) => item.role.name)].join(" "),
    filter: statusFilter,
    matchesFilter: (user, filter) => matchesAdminStatus(user.isActive, filter),
    sort, direction,
    comparators: {
      name: (a, b) => compareAdminText(a.fullName, b.fullName),
      email: (a, b) => compareAdminText(a.email, b.email),
      roles: (a, b) => a.roles.length - b.roles.length,
      status: (a, b) => Number(a.isActive) - Number(b.isActive),
    },
  }), [data.users, search, statusFilter, sort, direction]);


  const load = useCallback(async () => {
    try {
      setData(await apiRequest<UserData>("/api/v1/admin/users"));
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "LOAD_FAILED");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  function reset() {
    setCreating(false); setEditing(null); setFullName("");
    setEmail(""); setPassword(""); setRoleIds([]);
  }

  function edit(user: ManagedUser) {
    setCreating(false); setEditing(user.id); setFullName(user.fullName);
    setEmail(user.email); setPassword("");
    setRoleIds(user.roles.map((item) => item.roleId)); setFeedback("");
  }

  function checkRole(id: string, checked: boolean) {
    setRoleIds((value) => checked ? [...value, id] : value.filter((roleId) => roleId !== id));
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError(""); setFeedback("");
    try {
      const payload = { full_name: fullName, email, role_ids: roleIds };
      if (editing) {
        await apiRequest("/api/v1/admin/users/" + encodeURIComponent(editing), "PATCH", {
          ...payload, ...(password ? { new_password: password } : {}),
        });
      } else {
        await apiRequest("/api/v1/admin/users", "POST", { ...payload, password });
      }
      reset(); setFeedback("Akun pengguna berhasil disimpan. Bagikan sandi melalui kanal aman.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "SAVE_FAILED");
    } finally { setBusy(false); }
  }

  async function toggle(user: ManagedUser) {
    const action = user.isActive ? "menonaktifkan" : "mengaktifkan";
    if (!window.confirm("Yakin ingin " + action + " akun " + user.email + "? Sesi aktif akan dicabut.")) return;
    setBusy(true); setError(""); setFeedback("");
    try {
      await apiRequest("/api/v1/admin/users/" + encodeURIComponent(user.id), "PATCH", {
        is_active: !user.isActive,
      });
      setFeedback("Status akun berhasil diubah.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "SAVE_FAILED");
    } finally { setBusy(false); }
  }

  return (
    <section aria-labelledby="user-management-title" className="panel admin-panel">
      <div className="panel-head">
        <div>
          <h2 id="user-management-title">Manajemen Pengguna</h2>
          <p>Buat akun, tentukan role, nonaktifkan akses, dan atur ulang kata sandi. Akun sistem dilindungi.</p>
        </div>
        <button className="action-button" onClick={() => {
          if (creating) reset(); else { reset(); setCreating(true); }
        }} type="button">{creating ? "Batal" : "+ Tambah Pengguna"}</button>
      </div>
      {error ? <p className="form-error" role="alert">Kesalahan: {error}</p> : null}
      {feedback ? <p className="admin-feedback" role="status">{feedback}</p> : null}
      {creating || editing ? (
        <form className="form-grid admin-edit-form" onSubmit={(event) => void save(event)}>
          <label className="field">Nama lengkap
            <input autoComplete="off" maxLength={160} onChange={(event) => setFullName(event.target.value)}
              required value={fullName} />
          </label>
          <label className="field">Email login
            <input autoComplete="off" maxLength={320} onChange={(event) => setEmail(event.target.value)}
              required type="email" value={email} />
          </label>
          <label className="field">{editing ? "Kata sandi baru (kosongkan jika tidak diubah)" : "Kata sandi awal (minimum 12 karakter)"}
            <input autoComplete="new-password" minLength={12} maxLength={128} onChange={(event) =>
              setPassword(event.target.value)} required={!editing} type="password" value={password} />
          </label>
          <fieldset className="admin-checklist">
            <legend>Role pengguna</legend>
            <div className="admin-check-grid">
              {data.assignable_roles.map((role) => (
                <label key={role.id}>
                  <input checked={roleIds.includes(role.id)} onChange={(event) =>
                    checkRole(role.id, event.target.checked)} type="checkbox" />
                  <span><strong>{role.name}</strong><small>{role.code}</small></span>
                </label>
              ))}
              {!data.assignable_roles.length ? <p>Belum ada role kustom aktif. Buat role dahulu.</p> : null}
            </div>
          </fieldset>
          <p className="admin-hint">Sandi tidak akan ditampilkan kembali. Perubahan role atau reset password akan mencabut sesi login lama.</p>
          <div className="form-actions">
            <button className="action-button secondary" onClick={reset} type="button">Batal</button>
            <button className="action-button" disabled={busy || (!editing && roleIds.length === 0)} type="submit">
              {busy ? "Menyimpan..." : "Simpan pengguna"}
            </button>
          </div>
        </form>
      ) : null}
      {!loading ? (
        <AdminTableToolbar
          title="pengguna"
          search={search}
          onSearch={setSearch}
          filter={statusFilter}
          onFilter={setStatusFilter}
          filters={adminStatusFilters}
          sort={sort}
          onSort={setSort}
          sorts={[
            { value: "name", label: "Nama pengguna" },
            { value: "email", label: "Email" },
            { value: "roles", label: "Jumlah role" },
            { value: "status", label: "Status" },
          ]}
          direction={direction}
          onDirection={setDirection}
          total={data.users.length}
          visible={visibleUsers.length}
        />
      ) : null}
      {loading ? <p>Memuat pengguna...</p> : (
        <div className="table-wrap admin-table-wrap">
          <table className="data-table admin-table admin-table-users">
            <thead><tr><th scope="col">Pengguna</th><th scope="col">Role</th><th scope="col">Status</th>
              <th scope="col">Tindakan</th></tr></thead>
            <tbody>
              {visibleUsers.map((user) => {
                const protectedUser = user.id === currentUserId ||
                  user.roles.some((membership) => membership.role.code.startsWith("system:"));
                return (
                  <tr key={user.id}>
                    <td><strong>{user.fullName}</strong><small className="admin-description">{user.email}</small></td>
                    <td>{user.roles.length ? user.roles.map((item) => item.role.name).join(", ") : "Tanpa role"}</td>
                    <td><span className={user.isActive ? "admin-status admin-status-active" : "admin-status"}>{user.isActive ? "Aktif" : "Nonaktif"}</span></td>
                    <td className="admin-actions">
                      {protectedUser ? <span>{user.id === currentUserId ? "Akun sendiri" : "Akun sistem"}</span> : (
                        <>
                          <button className="action-button secondary" disabled={busy} onClick={() => edit(user)} type="button">Edit</button>
                          <button className="action-button secondary" disabled={busy} onClick={() => void toggle(user)} type="button">
                            {user.isActive ? "Nonaktifkan" : "Aktifkan"}
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
              {!visibleUsers.length ? <tr><td className="admin-empty-state" colSpan={4}>{data.users.length ? "Tidak ada pengguna sesuai pencarian atau filter." : "Belum ada pengguna."}</td></tr> : null}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
