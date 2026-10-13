import { PermissionPage } from "@/components/auth/permission-page";
import { ModulePlaceholder } from "@/components/layout/module-placeholder";

export default function ActivitiesPage() {
  return (
    <PermissionPage permission="activities:read">
      <ModulePlaceholder
        description="Modul kegiatan dan tim belum tersedia pada tahap routing ini."
        title="Kegiatan & Tim"
      />
    </PermissionPage>
  );
}
