import { AdminConsole } from "@/components/admin/admin-console";
import { PermissionPage } from "@/components/auth/permission-page";
import { requireServerPermission } from "@/modules/auth/authorization";

export default async function AdministrationPage() {
  const [read, masterData, users, roles, audit] = await Promise.all([
    requireServerPermission("administration:read"),
    requireServerPermission("administration:manage-master-data"),
    requireServerPermission("administration:manage-users"),
    requireServerPermission("administration:manage-roles"),
    requireServerPermission("administration:audit-read"),
  ]);

  return (
    <PermissionPage permission="administration:read">
      <AdminConsole
        currentUserId={read.ok ? read.actor.id : ""}
        canMasterData={masterData.ok}
        canUsers={users.ok}
        canRoles={roles.ok}
        canAudit={audit.ok}
      />
    </PermissionPage>
  );
}
