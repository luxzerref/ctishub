import { PermissionPage } from "@/components/auth/permission-page";
import { VisualPreview } from "@/components/dashboard/visual-preview";

export default function DashboardPage() {
  return (
    <PermissionPage permission="dashboard:read">
      <VisualPreview />
    </PermissionPage>
  );
}
