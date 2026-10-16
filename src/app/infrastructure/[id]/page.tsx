import { notFound } from "next/navigation";

import { PermissionPage } from "@/components/auth/permission-page";
import { VmAssetDetail } from "@/components/infrastructure/vm-asset-detail";
import { requireServerPermission } from "@/modules/auth/authorization";

export default async function VmAssetDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) notFound();
  const [
    updateAuthorization,
    archiveAuthorization,
    restoreAuthorization,
    credentialReadAuthorization,
    credentialSetAuthorization,
    credentialRevealAuthorization,
  ] = await Promise.all([
    requireServerPermission("vm-assets:update"),
    requireServerPermission("vm-assets:archive"),
    requireServerPermission("vm-assets:restore"),
    requireServerPermission("vm-credentials:read"),
    requireServerPermission("vm-credentials:set"),
    requireServerPermission("vm-credentials:reveal"),
  ]);

  return (
    <PermissionPage permission="infrastructure:read">
      <section className="section-heading">
        <div>
          <div className="crumb">CTIS / OPERATIONS / INVENTARIS VM</div>
          <h1>Detail VM</h1>
          <p>Informasi aset dan akses Credential Vault.</p>
        </div>
      </section>
      <VmAssetDetail
        canArchive={archiveAuthorization.ok}
        canReadCredentials={credentialReadAuthorization.ok}
        canRestore={restoreAuthorization.ok}
        canSetCredentials={credentialSetAuthorization.ok}
        canUpdate={updateAuthorization.ok}
        canRevealCredentials={credentialRevealAuthorization.ok}
        id={id}
      />
    </PermissionPage>
  );
}
