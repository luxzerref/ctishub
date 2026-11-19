import { AdminConsole } from "@/components/admin/admin-console";
import { PermissionPage } from "@/components/auth/permission-page";
import { requireServerPermission } from "@/modules/auth/authorization";

export default async function AdministrationPage() {
  const [read, masterData, users, roles, audit, hermesLink, stakeholderImport, activityImport, activityCreate, vmImport, vmCreate] = await Promise.all([
    requireServerPermission("administration:read"),
    requireServerPermission("administration:manage-master-data"),
    requireServerPermission("administration:manage-users"),
    requireServerPermission("administration:manage-roles"),
    requireServerPermission("administration:audit-read"),
    requireServerPermission("integrations:hermes:link"),
    requireServerPermission("stakeholders:import"),
    requireServerPermission("activities:import"),
    requireServerPermission("activities:create"),
    requireServerPermission("vm-assets:import"),
    requireServerPermission("vm-assets:create"),
  ]);

  return (
    <PermissionPage permission="administration:read">
      <AdminConsole
        currentUserId={read.ok ? read.actor.id : ""}
        canMasterData={masterData.ok}
        canUsers={users.ok}
        canRoles={roles.ok}
        canAudit={audit.ok}
        canHermesLink={hermesLink.ok}
        canImportStakeholders={stakeholderImport.ok}
        canImportActivities={activityImport.ok && activityCreate.ok}
        canImportVmAssets={vmImport.ok && vmCreate.ok}
      />
    </PermissionPage>
  );
}
