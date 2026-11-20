import { PermissionPage } from "@/components/auth/permission-page";
import { SectionHero } from "@/components/layout/section-hero";
import { ActivityCalendar } from "@/components/activities/activity-calendar";
import { requireServerPermission } from "@/modules/auth/authorization";

export default async function CalendarPage() {
  const stakeholderAuthorization = await requireServerPermission("stakeholders:read");
  return (
    <PermissionPage permission="activities:read">
      <SectionHero eyebrow="CTIS KALENDER" title="Kalender Kegiatan" description="Agenda dan jadwal operasional dalam zona waktu WIB." />
      <ActivityCalendar canReadStakeholders={stakeholderAuthorization.ok} />
    </PermissionPage>
  );
}
