import { PermissionPage } from "@/components/auth/permission-page";
import { ComingSoon } from "@/components/layout/coming-soon";

export default function AdministrationPage() {
  return (
    <PermissionPage permission="administration:read">
      <ComingSoon
        description="Pengelolaan administrasi lanjutan belum masuk rangkaian MVP saat ini."
        icon="settings"
        title="Administrasi"
      />
    </PermissionPage>
  );
}
