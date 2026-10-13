import { notFound } from "next/navigation";

import { PermissionPage } from "@/components/auth/permission-page";
import { StakeholderDetail } from "@/components/stakeholders/stakeholder-detail";

export default async function StakeholderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) {
    notFound();
  }

  return (
    <PermissionPage permission="stakeholders:read">
      <section className="section-heading">
        <div>
          <div className="crumb">CTIS / STAKEHOLDER PROFILE</div>
          <h1>Profil Stakeholder</h1>
          <p>Informasi yang tersedia pada basis data CTIS.</p>
        </div>
      </section>
      <StakeholderDetail id={id} />
    </PermissionPage>
  );
}
