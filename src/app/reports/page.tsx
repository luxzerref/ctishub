import { PermissionPage } from "@/components/auth/permission-page";
import { ComingSoon } from "@/components/layout/coming-soon";

export default function ReportsPage() {
  return (
    <PermissionPage permission="reports:read">
      <ComingSoon
        description="Rekap dan ekspor berizin belum masuk rangkaian MVP saat ini."
        icon="chart"
        title="Pelaporan"
      />
    </PermissionPage>
  );
}
