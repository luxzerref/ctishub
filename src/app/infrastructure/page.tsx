import { PermissionPage } from "@/components/auth/permission-page";
import { VmInventory } from "@/components/infrastructure/vm-inventory";
import { requireServerPermission } from "@/modules/auth/authorization";

export default async function InfrastructurePage() {
  const [createAuthorization, archiveAuthorization, restoreAuthorization] = await Promise.all([
    requireServerPermission("vm-assets:create"),
    requireServerPermission("vm-assets:archive"),
    requireServerPermission("vm-assets:restore"),
  ]);

  return (
    <PermissionPage permission="infrastructure:read">
      <section className="section-heading">
        <div>
          <div className="crumb">CTIS / OPERATIONS</div>
          <h1>Inventaris Infrastruktur</h1>
          <p>Daftar aset VM berdasarkan inventaris tersimpan.</p>
        </div>
      </section>
      <VmInventory
        canArchive={archiveAuthorization.ok}
        canCreate={createAuthorization.ok}
        canRestore={restoreAuthorization.ok}
      />
    </PermissionPage>
  );
}
