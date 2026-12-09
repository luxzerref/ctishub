import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";

import { PermissionPage } from "@/components/auth/permission-page";
import { SectionHero } from "@/components/layout/section-hero";
import { DocumentDetail } from "@/components/documents/document-detail";
import type { DocumentRegistryScopes } from "@/components/documents/document-file-manager";
import type { DocumentUploadScopes } from "@/components/documents/document-uploader";
import type { DocumentFileActionScopes } from "@/components/documents/document-file-actions";
import { requireServerPermission } from "@/modules/auth/authorization";
import { resolveDocumentFolder } from "@/modules/documents/catalog";
import { getDocumentDetailFromDatabase } from "@/modules/documents/detail-read";
import type { DocumentManagedFile } from "@/modules/documents/registry-types";

export const dynamic = "force-dynamic";

export default async function DocumentDetailPage({
  searchParams,
}: {
  searchParams: Promise<{ folder?: string; file?: string; document?: string }>;
}) {
  const params = await searchParams;
  let { folder, file } = params;
  const documentRead = await requireServerPermission("documents:read");
  const documentId = params.document;
  if (documentId !== undefined) {
    if (typeof documentId !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(documentId) ||
        !documentRead.ok || process.env.CTIS_DOCUMENT_REGISTRY_ENABLED !== "true") notFound();
    const permissions = documentRead.actor.permissions;
    if (!["administration:manage-master-data", "stakeholders:read", "activities:read"].every(permission => permissions.has(permission))) notFound();
    const record = await prisma.document.findUnique({ where: { id: documentId },
      select: { folderKey: true, fileName: true, archivedAt: true } });
    if (!record || record.archivedAt) notFound();
    folder = record.folderKey;
    file = record.fileName;
  }
  if (typeof folder !== "string" || !resolveDocumentFolder(folder) ||
      typeof file !== "string" || file.length > 240 ||
      !file || file.includes("/") || file.includes("\\") ||
      /[\u0000-\u001f\u007f]/u.test(file)) {
    notFound();
  }

  // One live permission lookup carries the actor's complete current role
  // grants. Avoid eight redundant session and database lookups on every view.
  const can = (permission: string): boolean =>
    documentRead.ok && documentRead.actor.permissions.has(permission);
  const manager = can("administration:manage-master-data");
  const nda = can("stakeholder-nda:create");
  const stakeholder = can("stakeholders:update");
  const internal = can("administration:read");
  const stakeholderRead = can("stakeholders:read");
  const activityRead = can("activities:read");
  const ndaRead = can("stakeholder-nda:read");

  const uploadScopes: DocumentUploadScopes = {
    enabled: process.env.CTIS_NEXTCLOUD_UPLOAD_ENABLED === "true" && manager,
    nda: nda, stakeholder: stakeholder, internal: internal,
  };
  const registryScopes: DocumentRegistryScopes = {
    enabled: process.env.CTIS_DOCUMENT_REGISTRY_ENABLED === "true",
    canManage: manager && stakeholderRead && activityRead,
    relinkEnabled: process.env.CTIS_DOCUMENT_RELINK_ENABLED === "true",
    indexEnabled: process.env.CTIS_DOCUMENT_INDEX_ENABLED === "true",
  };
  const fileActionScopes: DocumentFileActionScopes = {
    viewEnabled: process.env.CTIS_NEXTCLOUD_VIEW_ENABLED === "true" &&
      registryScopes.enabled && manager,
    archiveEnabled: process.env.CTIS_NEXTCLOUD_ARCHIVE_ENABLED === "true" &&
      registryScopes.enabled && registryScopes.canManage,
    ndaRead: ndaRead, stakeholderRead: stakeholderRead, internalRead: internal,
    ndaWrite: nda, stakeholderWrite: stakeholder, internalWrite: internal,
  };

  // The initial profile is rendered on the server from PostgreSQL.
  // No client loading gate and absolutely NO WebDAV / PDF request here.
  const folderInfo = resolveDocumentFolder(folder)!;
  const categoryAllowed = folderInfo.key === "nda-pks" ? ndaRead
    : folderInfo.group === "stakeholder" ? stakeholderRead : internal;
  const metadataEnabled = registryScopes.enabled && registryScopes.canManage &&
    documentRead.ok && categoryAllowed;
  let initialFile: DocumentManagedFile | null = null;
  let initialError: string | null = null;
  if (documentRead.ok && categoryAllowed) {
    try {
      initialFile = await getDocumentDetailFromDatabase(folder, file, {
        includeMetadata: metadataEnabled,
        useIndex: process.env.CTIS_DOCUMENT_INDEX_ENABLED === "true",
        ...(documentId ? { expectedDocumentId: documentId } : {}),
      });
      if (!initialFile) {
        initialError = "Dokumen ini belum tercatat pada indeks atau registrasi PostgreSQL. " +
          "Periksa sinkronisasi kategori atau status registrasi.";
      }
    } catch (caught) {
      console.error("Initial document metadata render failed.", {
        errorName: caught instanceof Error ? caught.name : "UnknownError",
      });
      initialError = "Metadata PostgreSQL belum dapat dibaca. Coba buka kembali halaman.";
    }
  }

  return (
    <PermissionPage permission="documents:read">
      <SectionHero eyebrow="JUSTCTIS HUB / DOKUMEN" title="Detail Dokumen"
        description="Pratinjau, metadata, hubungan stakeholder, dan pengelolaan arsip dokumen." />
      {categoryAllowed ? (
        <DocumentDetail key={(documentId ?? "") + ":" + folder + ":" + file} folderKey={folder} fileName={file}
          initialFile={initialFile} initialError={initialError}
          initialMetadataEnabled={metadataEnabled}
          registryScopes={registryScopes} uploadScopes={uploadScopes}
          fileActionScopes={fileActionScopes} canUpdateNda={can("stakeholder-nda:update")} />
      ) : (
        <section className="panel document-profile-notice" role="alert">
          Anda tidak memiliki izin membaca dokumen pada kategori ini.
        </section>
      )}
    </PermissionPage>
  );
}
