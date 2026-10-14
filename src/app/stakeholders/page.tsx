import { PermissionPage } from "@/components/auth/permission-page";
import { StakeholderList } from "@/components/stakeholders/stakeholder-list";
import { requireServerPermission } from "@/modules/auth/authorization";

export default async function StakeholdersPage() {
  const [createAuthorization, archiveAuthorization, restoreAuthorization] = await Promise.all([
    requireServerPermission("stakeholders:create"),
    requireServerPermission("stakeholders:archive"),
    requireServerPermission("stakeholders:restore"),
  ]);

  return (
    <PermissionPage permission="stakeholders:read">
      <section className="section-heading">
        <div>
          <div className="crumb">CTIS / DATA DIRECTORY</div>
          <h1>Stakeholder</h1>
          <p>Daftar stakeholder dari basis data CTIS.</p>
        </div>
      </section>
      <StakeholderList
        canArchive={archiveAuthorization.ok}
        canCreate={createAuthorization.ok}
        canRestore={restoreAuthorization.ok}
      />
    </PermissionPage>
  );
}
