import { PermissionPage } from "@/components/auth/permission-page";
import { ComingSoon } from "@/components/layout/coming-soon";

export default function FinancePage() {
  return (
    <PermissionPage permission="finance:read">
      <ComingSoon
        description="Keuangan, pengajuan, pencairan, dan perjalanan dinas belum masuk rangkaian MVP saat ini."
        icon="chart"
        title="Keuangan & Dinas"
      />
    </PermissionPage>
  );
}
