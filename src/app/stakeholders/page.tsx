import { PermissionPage } from "@/components/auth/permission-page";
import { ModulePlaceholder } from "@/components/layout/module-placeholder";

export default function StakeholdersPage() {
  return (
    <PermissionPage permission="stakeholders:read">
      <ModulePlaceholder
        description="Endpoint dan tabel Stakeholder menunggu penyelarasan kontrak ID dan sektor."
        title="Stakeholder"
      />
    </PermissionPage>
  );
}
