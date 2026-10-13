import { PermissionPage } from "@/components/auth/permission-page";
import { DashboardSummary } from "@/components/dashboard/dashboard-summary";

export default function HomePage() {
  return (
    <PermissionPage permission="dashboard:read">
      <DashboardSummary />
    </PermissionPage>
  );
}
