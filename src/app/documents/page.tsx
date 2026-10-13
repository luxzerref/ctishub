import { PermissionPage } from "@/components/auth/permission-page";
import { ModulePlaceholder } from "@/components/layout/module-placeholder";

export default function DocumentsPage() {
  return (
    <PermissionPage permission="documents:read">
      <ModulePlaceholder
        description="Modul dokumen dan NDA belum tersedia pada tahap routing ini."
        title="Dokumen & NDA"
      />
    </PermissionPage>
  );
}
