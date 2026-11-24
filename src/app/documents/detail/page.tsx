import { notFound } from "next/navigation";

import { PermissionPage } from "@/components/auth/permission-page";
import { SectionHero } from "@/components/layout/section-hero";
import { DocumentDetail } from "@/components/documents/document-detail";
import type { DocumentRegistryScopes } from "@/components/documents/document-file-manager";
import type { DocumentUploadScopes } from "@/components/documents/document-uploader";
import type { DocumentFileActionScopes } from "@/components/documents/document-file-actions";
import { requireServerPermission } from "@/modules/auth/authorization";
import { resolveDocumentFolder } from "@/modules/documents/catalog";

export const dynamic = "force-dynamic";

export default async function DocumentDetailPage({
  searchParams,
}: {
  searchParams: Promise<{ folder?: string; file?: string }>;
}) {
  const { folder, file } = await searchParams;
  if (typeof folder !== "string" || !resolveDocumentFolder(folder) ||
      typeof file !== "string" || file.length > 240 ||
      !file || file.includes("/") || file.includes("\\") ||
      /[\u0000-\u001f\u007f]/u.test(file)) {
    notFound();
  }

  const [manager, nda, stakeholder, internal, stakeholderRead, activityRead, ndaRead] = await Promise.all([
    requireServerPermission("administration:manage-master-data"),
    requireServerPermission("stakeholder-nda:create"),
    requireServerPermission("stakeholders:update"),
    requireServerPermission("administration:read"),
    requireServerPermission("stakeholders:read"),
    requireServerPermission("activities:read"),
    requireServerPermission("stakeholder-nda:read"),
  ]);

  const uploadScopes: DocumentUploadScopes = {
    enabled: process.env.CTIS_NEXTCLOUD_UPLOAD_ENABLED === "true" && manager.ok,
    nda: nda.ok, stakeholder: stakeholder.ok, internal: internal.ok,
  };
  const registryScopes: DocumentRegistryScopes = {
    enabled: process.env.CTIS_DOCUMENT_REGISTRY_ENABLED === "true",
    canManage: manager.ok && stakeholderRead.ok && activityRead.ok,
    relinkEnabled: process.env.CTIS_DOCUMENT_RELINK_ENABLED === "true",
  };
  const fileActionScopes: DocumentFileActionScopes = {
    viewEnabled: process.env.CTIS_NEXTCLOUD_VIEW_ENABLED === "true" &&
      registryScopes.enabled && manager.ok,
    archiveEnabled: process.env.CTIS_NEXTCLOUD_ARCHIVE_ENABLED === "true" &&
      registryScopes.enabled && registryScopes.canManage,
    ndaRead: ndaRead.ok, stakeholderRead: stakeholderRead.ok, internalRead: internal.ok,
    ndaWrite: nda.ok, stakeholderWrite: stakeholder.ok, internalWrite: internal.ok,
  };

  return (
    <PermissionPage permission="documents:read">
      <SectionHero eyebrow="JUSTCTIS HUB / DOKUMEN" title="Detail Dokumen"
        description="Pratinjau, metadata, hubungan stakeholder, dan pengelolaan arsip dokumen." />
      <DocumentDetail folderKey={folder} fileName={file}
        registryScopes={registryScopes} uploadScopes={uploadScopes}
        fileActionScopes={fileActionScopes} />
    </PermissionPage>
  );
}
