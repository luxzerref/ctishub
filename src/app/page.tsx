import { PermissionPage } from "@/components/auth/permission-page";
import { VisualPreview } from "@/components/dashboard/visual-preview";

export default function HomePage() {
  return (
    <PermissionPage permission="dashboard:read">
      <VisualPreview />
    </PermissionPage>
  );
}
