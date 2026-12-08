import { PermissionPage } from "@/components/auth/permission-page";
import { SectionHero } from "@/components/layout/section-hero";
import { ActivityCalendar } from "@/components/activities/activity-calendar";
import { requireServerPermission } from "@/modules/auth/authorization";

export default async function CalendarPage() {
  const [stakeholderAuthorization, importAuthorization, createAuthorization] = await Promise.all([
    requireServerPermission("stakeholders:read"),
    requireServerPermission("activities:import"),
    requireServerPermission("activities:create"),
  ]);
  return (
    <PermissionPage permission="activities:read">
      <SectionHero eyebrow="CTIS KALENDER" title="Kalender Kegiatan" description="Agenda dan jadwal operasional dalam zona waktu WIB." />
      <ActivityCalendar canReadStakeholders={stakeholderAuthorization.ok}
        canImport={importAuthorization.ok && createAuthorization.ok} />
    </PermissionPage>
  );
}
