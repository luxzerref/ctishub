import { PermissionPage } from "@/components/auth/permission-page";
import { ModulePlaceholder } from "@/components/layout/module-placeholder";

export default function FinancePage() {
  return (
    <PermissionPage permission="finance:read">
      <ModulePlaceholder
        description="Modul keuangan dan perjalanan dinas belum tersedia pada tahap routing ini."
        title="Keuangan & Dinas"
      />
    </PermissionPage>
  );
}
