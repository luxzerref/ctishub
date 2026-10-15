import { PermissionPage } from "@/components/auth/permission-page";
import { ActivityForm } from "@/components/activities/activity-form";
import { requireServerPermission } from "@/modules/auth/authorization";

export default async function NewActivityPage() {
  const [createAuthorization, stakeholderAuthorization] = await Promise.all([
    requireServerPermission("activities:create"),
    requireServerPermission("stakeholders:read"),
  ]);
  return (
    <PermissionPage permission="activities:read">
      <section className="section-heading">
        <div>
          <div className="crumb">CTIS / KEGIATAN</div>
          <h1>Tambah Kegiatan</h1>
          <p>Catat agenda operasional dan jadwal kegiatan CTIS.</p>
        </div>
      </section>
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
