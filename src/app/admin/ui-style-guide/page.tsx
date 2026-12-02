import { redirect } from "next/navigation";
import { requireServerPermission } from "@/modules/auth/authorization";
import { SectionHero } from "@/components/layout/section-hero";
import { UiStyleGuide } from "@/components/admin/ui-style-guide";
import "./ui-style-guide.css";

export const dynamic = "force-dynamic";

export default async function UiStyleGuidePage() {
  // Reuse existing administrative permissions. This page has no data APIs
  // or write capabilities and does not create any new permission grant.
  const auth = await requireServerPermission("administration:read");
  if (!auth.ok && auth.status === 401) redirect("/login");
  if (!auth.ok || !auth.actor.permissions.has("administration:manage-roles")) {
    return <section className="panel" role="alert" aria-label="Akses tidak diizinkan">
      <div className="panel-head"><div>
        <h1>Akses tidak diizinkan</h1>
        <p>UI Style Guide memerlukan izin Administrasi dan kelola role.</p>
      </div></div>
    </section>;
  }
  return <>
    <SectionHero eyebrow="JUSTCTIS DESIGN SYSTEM V3" title="UI Style Guide"
      description="Retro Pastel Workspace — katalog komponen asli, tema, dan standar tampilan JUSTCTIS HUB."
      tagline={["ONE DESIGN.", "ALL MODULES."]} />
    <UiStyleGuide />
  </>;
}
