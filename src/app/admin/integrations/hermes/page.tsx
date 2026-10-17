import { redirect } from "next/navigation";

import { HermesAccountLinks } from "@/components/integrations/hermes-account-links";
import { requireServerPermission } from "@/modules/auth/authorization";

export default async function HermesIntegrationPage() {
  const authorization = await requireServerPermission("integrations:hermes:link");
  if (!authorization.ok && authorization.status === 401) redirect("/login");
  if (!authorization.ok) {
    return (
      <section aria-label="Akses tidak diizinkan" className="panel" role="alert">
        <div className="panel-head"><div><h2>Akses tidak diizinkan</h2><p>Akun ini belum memiliki permission integrations:hermes:link.</p></div></div>
      </section>
    );
  }

  return (
    <>
      <header className="section-heading">
        <div><h1>Integrasi Hermes</h1><p>Hubungkan akun Telegram melalui challenge dan persetujuan CTIS.</p></div>
      </header>
      <HermesAccountLinks />
    </>
  );
}
