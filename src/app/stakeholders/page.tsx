import { PermissionPage } from "@/components/auth/permission-page";
import { SectionHero } from "@/components/layout/section-hero";
import { StakeholderList } from "@/components/stakeholders/stakeholder-list";
import { requireServerPermission } from "@/modules/auth/authorization";
import { stakeholderStatuses } from "@/modules/stakeholders/contract";

type StakeholderSearchParams = {
  sector_id?: string | string[];
  stakeholder_status?: string | string[];
};

export default async function StakeholdersPage({
  searchParams,
}: {
  searchParams: Promise<StakeholderSearchParams>;
}) {
  const params = await searchParams;
  const rawSectorId = Array.isArray(params.sector_id) ? "" : params.sector_id ?? "";
  const initialSectorId = /^[A-Za-z0-9_-]{1,64}$/.test(rawSectorId) ? rawSectorId : "";
  const rawStatus = Array.isArray(params.stakeholder_status) ? "" : params.stakeholder_status ?? "";
  const initialStatus = stakeholderStatuses.find((status) => status === rawStatus) ?? "";
  const [createAuthorization, archiveAuthorization, restoreAuthorization, importAuthorization, updateAuthorization] = await Promise.all([
    requireServerPermission("stakeholders:create"),
    requireServerPermission("stakeholders:archive"),
    requireServerPermission("stakeholders:restore"),
    requireServerPermission("stakeholders:import"),
    requireServerPermission("stakeholders:update"),
  ]);

  return (
    <PermissionPage permission="stakeholders:read">
      <SectionHero eyebrow="CTIS STAKEHOLDER" title="Stakeholder" description="Kelola direktori instansi, sektor, dan status implementasi." />
      <StakeholderList
        canArchive={archiveAuthorization.ok}
        canCreate={createAuthorization.ok}
        canImport={importAuthorization.ok}
        canBulkUpdate={importAuthorization.ok && updateAuthorization.ok &&
          (!importAuthorization.ok || !updateAuthorization.ok || importAuthorization.actor.id === updateAuthorization.actor.id)}
        canRestore={restoreAuthorization.ok}
        initialSectorId={initialSectorId}
        initialStatus={initialStatus}
        key={`${initialSectorId}:${initialStatus}`}
      />
    </PermissionPage>
  );
}
