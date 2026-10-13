import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import type { NavigationPermission } from "@/config/navigation";
import { requireServerPermission } from "@/modules/auth/authorization";

export async function PermissionPage({
  permission,
  children,
}: {
  permission: NavigationPermission;
  children: ReactNode;
}) {
  const authorization = await requireServerPermission(permission);
  if (!authorization.ok && authorization.status === 401) {
    redirect("/login");
  }

  if (!authorization.ok) {
    return (
      <section aria-labelledby="access-denied-title" className="panel" role="alert">
        <div className="panel-head">
          <div>
            <h1 id="access-denied-title">Akses tidak diizinkan</h1>
            <p>Akun ini belum memiliki permission untuk membuka halaman tersebut.</p>
          </div>
        </div>
      </section>
    );
  }

  return children;
}
