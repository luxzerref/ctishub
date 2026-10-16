import Link from "next/link";

import { PermissionPage } from "@/components/auth/permission-page";
import { VmAssetForm } from "@/components/infrastructure/vm-asset-form";
import { requireServerPermission } from "@/modules/auth/authorization";

export default async function NewVmAssetPage() {
  const authorization = await requireServerPermission("vm-assets:create");

  return (
    <PermissionPage permission="infrastructure:read">
      <section className="section-heading">
        <div>
          <div className="crumb">CTIS / OPERATIONS / INVENTARIS VM</div>
          <h1>Tambah VM</h1>
          <p>Masukkan metadata aset infrastruktur.</p>
        </div>
      </section>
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
