import { PermissionPage } from "@/components/auth/permission-page";
import { ModulePlaceholder } from "@/components/layout/module-placeholder";

export default function InfrastructurePage() {
  return (
    <PermissionPage permission="infrastructure:read">
      <ModulePlaceholder
        description="Modul aset dan infrastruktur belum tersedia pada tahap routing ini."
        title="Aset & Infrastruktur"
      />
    </PermissionPage>
  );
}
