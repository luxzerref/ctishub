import { PermissionPage } from "@/components/auth/permission-page";
import { ModulePlaceholder } from "@/components/layout/module-placeholder";

export default function ReportsPage() {
  return (
    <PermissionPage permission="reports:read">
      <ModulePlaceholder
        description="Modul pelaporan belum tersedia pada tahap routing ini."
        title="Pelaporan"
      />
    </PermissionPage>
  );
}
