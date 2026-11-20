import Link from "next/link";

import { PermissionPage } from "@/components/auth/permission-page";
import { SectionHero } from "@/components/layout/section-hero";
import { VmAssetForm } from "@/components/infrastructure/vm-asset-form";
import { requireServerPermission } from "@/modules/auth/authorization";

export default async function NewVmAssetPage() {
  const authorization = await requireServerPermission("vm-assets:create");

  return (
    <PermissionPage permission="infrastructure:read">
      <SectionHero eyebrow="CTIS INFRASTRUKTUR" title="Tambah VM" description="Masukkan metadata aset infrastruktur." />
      {authorization.ok ? (
        <VmAssetForm />
      ) : (
        <section aria-label="Akses tidak diizinkan" className="panel" role="alert">
          <div className="panel-head">
            <div>
              <h2>Akses tidak diizinkan</h2>
              <p>Akun Anda tidak memiliki permission untuk membuat VM.</p>
            </div>
          </div>
        </section>
      )}
      <p className="vm-back-link">
        <Link href="/infrastructure">Kembali ke inventaris</Link>
      </p>
    </PermissionPage>
  );
}
