import { PermissionPage } from "@/components/auth/permission-page";
import { SectionHero } from "@/components/layout/section-hero";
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
      <SectionHero eyebrow="CTIS KEGIATAN" title="Manajemen Kegiatan" description="Kelola agenda dan aktivitas operasional CTIS." />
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
