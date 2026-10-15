import { PermissionPage } from "@/components/auth/permission-page";
import { ActivityCalendar } from "@/components/activities/activity-calendar";
import { requireServerPermission } from "@/modules/auth/authorization";

export default async function CalendarPage() {
  const stakeholderAuthorization = await requireServerPermission("stakeholders:read");
  return (
    <PermissionPage permission="activities:read">
      <section className="section-heading">
        <div>
          <div className="crumb">CTIS / WORKSPACE</div>
          <h1>Kalender Kegiatan</h1>
          <p>Agenda kegiatan operasional CTIS dalam zona waktu WIB.</p>
        </div>
      </section>
      <ActivityCalendar canReadStakeholders={stakeholderAuthorization.ok} />
    </PermissionPage>
  );
}
