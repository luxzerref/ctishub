import { notFound } from "next/navigation";

import { PermissionPage } from "@/components/auth/permission-page";
import { SectionHero } from "@/components/layout/section-hero";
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
    auditAuthorization,
    assetReadAuthorization,
  ] = await Promise.all([
    requireServerPermission("vm-assets:update"),
    requireServerPermission("vm-assets:archive"),
    requireServerPermission("vm-assets:restore"),
    requireServerPermission("vm-credentials:read"),
    requireServerPermission("vm-credentials:set"),
    requireServerPermission("vm-credentials:reveal"),
    requireServerPermission("administration:audit-read"),
    requireServerPermission("vm-assets:read"),
  ]);

  return (
    <PermissionPage permission="infrastructure:read">
      <SectionHero eyebrow="CTIS INFRASTRUKTUR" title="Detail VM" description="Informasi aset dan akses Credential Vault." />
      <VmAssetDetail
        canArchive={archiveAuthorization.ok}
        canReadCredentials={credentialReadAuthorization.ok}
        canReadHistory={assetReadAuthorization.ok && credentialReadAuthorization.ok && auditAuthorization.ok}
        canRestore={restoreAuthorization.ok}
        canSetCredentials={credentialSetAuthorization.ok}
        canUpdate={updateAuthorization.ok}
        canRevealCredentials={credentialRevealAuthorization.ok}
        id={id}
      />
    </PermissionPage>
  );
}
