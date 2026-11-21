import { PermissionPage } from "@/components/auth/permission-page";
import { DashboardSummary } from "@/components/dashboard/dashboard-summary";

export default function DashboardInternalPage() {
  return (
    <PermissionPage permission="dashboard:read">
      <DashboardSummary view="internal" />
    </PermissionPage>
  );
}
