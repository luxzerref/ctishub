import { notFound } from "next/navigation";

import { PermissionPage } from "@/components/auth/permission-page";
import { SectionHero } from "@/components/layout/section-hero";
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
    documentsAuthorization,
    documentManagerAuthorization,
    activityReadAuthorization,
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
    requireServerPermission("documents:read"),
    requireServerPermission("administration:manage-master-data"),
    requireServerPermission("activities:read"),
  ]);

  const linkedDocsEnabled = process.env.CTIS_DOCUMENT_REGISTRY_ENABLED === "true" &&
    documentsAuthorization.ok && documentManagerAuthorization.ok && activityReadAuthorization.ok;
  const linkedUploadEnabled = linkedDocsEnabled &&
    process.env.CTIS_NEXTCLOUD_UPLOAD_ENABLED === "true";
  const linkPermissions = documentsAuthorization.ok ? documentsAuthorization.actor.permissions : new Set<string>();

  return (
    <PermissionPage permission="stakeholders:read">
      <SectionHero eyebrow="CTIS STAKEHOLDER" title="Detail Stakeholder" description="Profil, progres, persetujuan, dan aset stakeholder." />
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
        canViewLinkedDocs={linkedDocsEnabled}
        canUploadNda={linkedUploadEnabled && ndaCreateAuthorization.ok}
        canUploadOther={linkedUploadEnabled && updateAuthorization.ok}
        canLinkNda={linkedDocsEnabled && ndaCreateAuthorization.ok && linkPermissions.has("stakeholders:read") && linkPermissions.has("stakeholder-nda:read")}
        canLinkOther={linkedDocsEnabled && updateAuthorization.ok && linkPermissions.has("stakeholders:read")}
        id={id}
      />
    </PermissionPage>
  );
}
