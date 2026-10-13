import { PermissionPage } from "@/components/auth/permission-page";
import { DashboardSummary } from "@/components/dashboard/dashboard-summary";

export default function DashboardPage() {
  return (
    <PermissionPage permission="dashboard:read">
      <DashboardSummary />
    </PermissionPage>
  );
}
