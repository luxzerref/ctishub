import { PermissionPage } from "@/components/auth/permission-page";
import { DocumentFileManager, type DocumentRegistryScopes } from "@/components/documents/document-file-manager";
import type { DocumentUploadScopes } from "@/components/documents/document-uploader";
import { SectionHero } from "@/components/layout/section-hero";
import { requireServerPermission } from "@/modules/auth/authorization";

export const dynamic = "force-dynamic";

export default async function DocumentsPage() {
  const [manager, nda, stakeholder, internal, stakeholderRead, activityRead] = await Promise.all([
    requireServerPermission("administration:manage-master-data"),
    requireServerPermission("stakeholder-nda:create"),
    requireServerPermission("stakeholders:update"),
    requireServerPermission("administration:read"),
    requireServerPermission("stakeholders:read"),
    requireServerPermission("activities:read"),
  ]);
  const uploadScopes: DocumentUploadScopes = {
    enabled: process.env.CTIS_NEXTCLOUD_UPLOAD_ENABLED === "true" && manager.ok,
    nda: nda.ok,
    stakeholder: stakeholder.ok,
    internal: internal.ok,
  };

  const registryScopes: DocumentRegistryScopes = {
    enabled: process.env.CTIS_DOCUMENT_REGISTRY_ENABLED === "true",
    canManage: manager.ok && stakeholderRead.ok && activityRead.ok,
  };
  return (
    <PermissionPage permission="documents:read">
      <SectionHero eyebrow="JUSTCTIS HUB / DOKUMEN" title="Pusat Dokumen"
        description="Arsip dokumen stakeholder dan internal terintegrasi Nextcloud." />
      <DocumentFileManager uploadScopes={uploadScopes} registryScopes={registryScopes} />
    </PermissionPage>
  );
}
