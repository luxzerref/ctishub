import { PermissionPage } from "@/components/auth/permission-page";
import { ActivityList } from "@/components/activities/activity-list";
import { requireServerPermission } from "@/modules/auth/authorization";

export default async function ActivitiesPage() {
  const [createAuthorization, updateAuthorization, archiveAuthorization, restoreAuthorization, stakeholderAuthorization] =
    await Promise.all([
      requireServerPermission("activities:create"),
      requireServerPermission("activities:update"),
      requireServerPermission("activities:archive"),
      requireServerPermission("activities:restore"),
      requireServerPermission("stakeholders:read"),
    ]);
  return (
    <PermissionPage permission="activities:read">
      <section className="section-heading activity-page-heading">
        <div>
          <div className="crumb">CTIS / WORKSPACE</div>
          <h1>Manajemen Kegiatan</h1>
          <p>Pengelolaan agenda dan aktivitas operasional CTIS</p>
        </div>
      </section>
      <ActivityList
        canArchive={archiveAuthorization.ok}
        canCreate={createAuthorization.ok}
        canReadStakeholders={stakeholderAuthorization.ok}
        canRestore={restoreAuthorization.ok}
        canUpdate={updateAuthorization.ok}
      />
    </PermissionPage>
  );
}
