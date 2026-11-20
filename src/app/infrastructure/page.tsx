import { PermissionPage } from "@/components/auth/permission-page";
import { SectionHero } from "@/components/layout/section-hero";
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
      <SectionHero eyebrow="CTIS INFRASTRUKTUR" title="Inventaris Infrastruktur" description="Daftar aset virtual machine dan infrastruktur tersimpan." />
      <VmInventory
        canArchive={archiveAuthorization.ok}
        canCreate={createAuthorization.ok}
        canRestore={restoreAuthorization.ok}
      />
    </PermissionPage>
  );
}
