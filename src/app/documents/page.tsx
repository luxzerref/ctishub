import { PermissionPage } from "@/components/auth/permission-page";
import { ComingSoon } from "@/components/layout/coming-soon";

export default function DocumentsPage() {
  return (
    <PermissionPage permission="documents:read">
      <ComingSoon
        description="Register dokumen terpisah dan persuratan belum masuk rangkaian MVP saat ini."
        icon="file"
        title="Dokumen & NDA"
      />
    </PermissionPage>
  );
}
