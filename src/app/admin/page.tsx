import { PermissionPage } from "@/components/auth/permission-page";
import { ComingSoon } from "@/components/layout/coming-soon";
import Link from "next/link";

export default function AdministrationPage() {
  return (
    <PermissionPage permission="administration:read">
      <ComingSoon
        description="Pengelolaan administrasi lanjutan belum masuk rangkaian MVP saat ini."
        icon="settings"
        title="Administrasi"
      />
      <section aria-labelledby="hermes-admin-link-title" className="panel" style={{ marginTop: 16 }}>
        <div className="panel-head">
          <div><h2 id="hermes-admin-link-title">Hermes Agent Telegram</h2><p>Kelola tautan akun Telegram milik akun CTIS yang sedang login.</p></div>
          <Link className="panel-link" href="/admin/integrations/hermes">Buka pengaturan</Link>
        </div>
      </section>
    </PermissionPage>
  );
}
