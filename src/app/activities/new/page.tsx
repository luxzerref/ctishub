import { PermissionPage } from "@/components/auth/permission-page";
import { SectionHero } from "@/components/layout/section-hero";
import { ActivityForm } from "@/components/activities/activity-form";
import { requireServerPermission } from "@/modules/auth/authorization";

export default async function NewActivityPage() {
  const [createAuthorization, stakeholderAuthorization] = await Promise.all([
    requireServerPermission("activities:create"),
    requireServerPermission("stakeholders:read"),
  ]);
  return (
    <PermissionPage permission="activities:read">
      <SectionHero eyebrow="CTIS KEGIATAN" title="Tambah Kegiatan" description="Catat agenda dan jadwal kegiatan CTIS." />
      {createAuthorization.ok ? (
        <ActivityForm canReadStakeholders={stakeholderAuthorization.ok} />
      ) : (
        <section aria-label="Akses tidak diizinkan" className="panel" role="alert">
          <div className="panel-head"><div><h2>Akses tidak diizinkan</h2><p>Akun ini belum memiliki permission activities:create.</p></div></div>
        </section>
      )}
    </PermissionPage>
  );
}
