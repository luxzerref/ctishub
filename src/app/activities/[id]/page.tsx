import { notFound } from "next/navigation";

import { ActivityDetail } from "@/components/activities/activity-detail";
import { PermissionPage } from "@/components/auth/permission-page";
import { requireServerPermission } from "@/modules/auth/authorization";

export default async function ActivityDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ edit?: string; saved?: string }>;
}) {
  const { id } = await params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) notFound();
  const [{ edit, saved }, updateAuthorization, archiveAuthorization, restoreAuthorization, stakeholderAuthorization] =
    await Promise.all([
      searchParams,
      requireServerPermission("activities:update"),
      requireServerPermission("activities:archive"),
      requireServerPermission("activities:restore"),
      requireServerPermission("stakeholders:read"),
    ]);
  return (
    <PermissionPage permission="activities:read">
      <section className="section-heading">
        <div>
          <div className="crumb">CTIS / WORKSPACE</div>
          <h1>Detail Kegiatan</h1>
          <p>Informasi agenda dan aktivitas operasional CTIS.</p>
        </div>
      </section>
      <ActivityDetail
        canArchive={archiveAuthorization.ok}
        canReadStakeholders={stakeholderAuthorization.ok}
        canRestore={restoreAuthorization.ok}
        canUpdate={updateAuthorization.ok}
        id={id}
        initialEditing={edit === "true"}
        initialSaved={saved === "true"}
      />
    </PermissionPage>
  );
}
