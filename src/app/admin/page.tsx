import { PermissionPage } from "@/components/auth/permission-page";
import { ModulePlaceholder } from "@/components/layout/module-placeholder";

export default function AdministrationPage() {
  return (
    <PermissionPage permission="administration:read">
      <ModulePlaceholder
        description="Modul administrasi belum tersedia pada tahap routing ini."
        title="Administrasi"
      />
    </PermissionPage>
  );
}
