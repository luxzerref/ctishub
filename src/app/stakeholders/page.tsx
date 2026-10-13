import { PermissionPage } from "@/components/auth/permission-page";
import { StakeholderList } from "@/components/stakeholders/stakeholder-list";

export default function StakeholdersPage() {
  return (
    <PermissionPage permission="stakeholders:read">
      <section className="section-heading">
        <div>
          <div className="crumb">CTIS / DATA DIRECTORY</div>
          <h1>Stakeholder</h1>
          <p>Daftar stakeholder dari basis data CTIS.</p>
        </div>
      </section>
      <StakeholderList />
    </PermissionPage>
  );
}
