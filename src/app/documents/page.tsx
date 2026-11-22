import { PermissionPage } from "@/components/auth/permission-page";
import { DocumentFileManager } from "@/components/documents/document-file-manager";
import { SectionHero } from "@/components/layout/section-hero";

export default function DocumentsPage() {
  return (
    <PermissionPage permission="documents:read">
      <SectionHero eyebrow="JUSTCTIS HUB / DOKUMEN" title="Pusat Dokumen"
        description="Arsip dokumen stakeholder dan internal terintegrasi Nextcloud." />
      <DocumentFileManager />
    </PermissionPage>
  );
}
