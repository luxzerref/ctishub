import { notFound } from "next/navigation";

import { PermissionPage } from "@/components/auth/permission-page";
import { StakeholderDetail } from "@/components/stakeholders/stakeholder-detail";
import { requireServerPermission } from "@/modules/auth/authorization";

export default async function StakeholderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) {
    notFound();
  }

  const [
    updateAuthorization,
    archiveAuthorization,
    restoreAuthorization,
    progressAuthorization,
    ndaCreateAuthorization,
    ndaUpdateAuthorization,
    ipCreateAuthorization,
    ipUpdateAuthorization,
    csirtUpdateAuthorization,
  ] = await Promise.all([
    requireServerPermission("stakeholders:update"),
    requireServerPermission("stakeholders:archive"),
    requireServerPermission("stakeholders:restore"),
    requireServerPermission("stakeholder-progress:update"),
    requireServerPermission("stakeholder-nda:create"),
    requireServerPermission("stakeholder-nda:update"),
    requireServerPermission("stakeholder-ip:create"),
    requireServerPermission("stakeholder-ip:update"),
    requireServerPermission("stakeholder-csirt:update"),
  ]);

  return (
    <PermissionPage permission="stakeholders:read">
      <section className="section-heading">
        <div>
          <div className="crumb">CTIS / STAKEHOLDER</div>
          <h1>Detail Stakeholder</h1>
          <p>Profil, progres, persetujuan, dan aset yang tersedia.</p>
        </div>
      </section>
      <StakeholderDetail
        canArchive={archiveAuthorization.ok}
        canCreateIpAsset={ipCreateAuthorization.ok}
        canCreateNda={ndaCreateAuthorization.ok}
        canManageProgress={progressAuthorization.ok}
        canRestore={restoreAuthorization.ok}
        canUpdate={updateAuthorization.ok}
        canUpdateCsirt={csirtUpdateAuthorization.ok}
        canUpdateIpAsset={ipUpdateAuthorization.ok}
        canUpdateNda={ndaUpdateAuthorization.ok}
        id={id}
      />
    </PermissionPage>
  );
}
