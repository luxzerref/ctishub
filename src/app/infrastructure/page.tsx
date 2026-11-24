import Link from "next/link";

import { PermissionPage } from "@/components/auth/permission-page";
import { SectionHero } from "@/components/layout/section-hero";
import { VmInventory } from "@/components/infrastructure/vm-inventory";
import { StakeholderIpInventory } from "@/components/infrastructure/stakeholder-ip-inventory";
import { requireServerPermission } from "@/modules/auth/authorization";

type SearchParams = { view?: string | string[] };

export default async function InfrastructurePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const selectedView = params.view === "stakeholder-assets" ? "stakeholder-assets" : "vm";
  const [
    createAuthorization, archiveAuthorization, restoreAuthorization,
    stakeholderAuthorization, ipAuthorization,
  ] = await Promise.all([
    requireServerPermission("vm-assets:create"),
    requireServerPermission("vm-assets:archive"),
    requireServerPermission("vm-assets:restore"),
    requireServerPermission("stakeholders:read"),
    requireServerPermission("stakeholder-ip:read"),
  ]);
  const canViewStakeholderIp = stakeholderAuthorization.ok && ipAuthorization.ok;

  return (
    <PermissionPage permission="infrastructure:read">
      <SectionHero eyebrow="CTIS INFRASTRUKTUR" title="Inventaris Infrastruktur"
        description="Inventaris VM CTIS dan daftar IP whitelist yang terkait ke stakeholder." />
      <nav className="stakeholder-tabs" aria-label="Jenis inventaris infrastruktur">
        <Link className={selectedView === "vm" ? "stakeholder-tab active" : "stakeholder-tab"}
          aria-current={selectedView === "vm" ? "page" : undefined}
          href="/infrastructure">
          Inventaris VM CTIS
        </Link>
        {canViewStakeholderIp ? (
          <Link className={selectedView === "stakeholder-assets" ? "stakeholder-tab active" : "stakeholder-tab"}
            aria-current={selectedView === "stakeholder-assets" ? "page" : undefined}
            href="/infrastructure?view=stakeholder-assets">
            Aset Stakeholder (IP Whitelist)
          </Link>
        ) : null}
      </nav>
      {selectedView === "stakeholder-assets"
        ? canViewStakeholderIp ? <StakeholderIpInventory />
          : <p className="stakeholder-readonly-note" role="alert">
            Anda belum memiliki izin melihat data IP whitelist lintas stakeholder.
          </p>
        : <VmInventory
            canArchive={archiveAuthorization.ok}
            canCreate={createAuthorization.ok}
            canRestore={restoreAuthorization.ok}
          />}
    </PermissionPage>
  );
}
