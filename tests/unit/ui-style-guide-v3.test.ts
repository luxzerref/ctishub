import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it, vi, beforeEach } from "vitest";
const mocks = vi.hoisted(() => ({ auth: vi.fn(), redirect: vi.fn((target: string) => { throw new Error("REDIRECT:" + target); }) }));
vi.mock("@/modules/auth/authorization", () => ({ requireServerPermission: mocks.auth }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
import UiStyleGuidePage from "@/app/admin/ui-style-guide/page";
import { UiStyleGuide } from "@/components/admin/ui-style-guide";
import { CtisIconButton } from "@/components/ui/ctis-actions";
import { getBreadcrumbItems } from "@/config/navigation";
import { AdminConsole } from "@/components/admin/admin-console";

const read = (path: string) => readFileSync(path, "utf8");
const adminProps = { currentUserId: "demo", canMasterData: false, canUsers: false, canRoles: false, canAudit: false, canHermesLink: false,
  canImportStakeholders: false, canImportActivities: false, canImportVmAssets: false };

describe("JUSTCTIS Design System V3 foundation", () => {
  beforeEach(() => vi.clearAllMocks());
  it("redirects an unauthenticated visitor", async () => {
    mocks.auth.mockResolvedValue({ ok: false, status: 401 });
    await expect(UiStyleGuidePage()).rejects.toThrow("REDIRECT:/login");
    expect(mocks.auth).toHaveBeenCalledWith("administration:read");
  });
  it("does not show the catalogue to an account with read-only Administration", async () => {
    mocks.auth.mockResolvedValue({ ok: true, actor: { permissions: new Set(["administration:read"]) } });
    const html = renderToStaticMarkup(await UiStyleGuidePage());
    expect(html).toContain("Akses tidak diizinkan");
    expect(html).not.toContain("Instansi Contoh A");
  });
  it("also denies an account without Administration read", async () => {
    mocks.auth.mockResolvedValue({ ok: false, status: 403 });
    expect(renderToStaticMarkup(await UiStyleGuidePage())).toContain("Akses tidak diizinkan");
  });
  it("renders the actual catalogue for an authorized administrator", async () => {
    mocks.auth.mockResolvedValue({ ok: true, actor: { permissions: new Set(["administration:read", "administration:manage-roles"]) } });
    const html = renderToStaticMarkup(await UiStyleGuidePage());
    expect(html).toContain("UI Style Guide");
    expect(html).toContain("Instansi Contoh A");
    expect(html).toContain("Tidak ada data operasional");
  });
  it("keeps the internal catalogue out of the operational Administration menu", () => {
    expect(renderToStaticMarkup(createElement(AdminConsole, adminProps))).not.toContain("/admin/ui-style-guide");
    expect(renderToStaticMarkup(createElement(AdminConsole, { ...adminProps, canRoles: true }))).not.toContain('href="/admin/ui-style-guide"');
    expect(getBreadcrumbItems("/admin/ui-style-guide")).toEqual([{ label: "Administrasi", href: "/admin", current: false }, { label: "UI Style Guide", current: true }]);
  });
  it("renders every live specimen, using semantic shared components and fake data only", () => {
    const html = renderToStaticMarkup(createElement(UiStyleGuide));
    for (const id of ["theme", "type", "actions", "badges", "dashboard", "table", "form", "dialogs", "states"]) expect(html).toContain('id="guide-' + id + '"');
    for (const name of ["sage", "sky", "lavender", "rose", "peach", "mint", "teal", "indigo"]) expect(html).toContain("theme-accent-dot--" + name);
    expect(html).toContain("dashboard-pastel-bar-row");
    expect(html).toContain("ctis-mobile-card-table");
    expect(html).toContain("ctis-action-spinner");
    expect(html).toContain("admin-notice-dialog");
    const src = read("src/components/admin/ui-style-guide.tsx");
    expect(src).not.toMatch(/\bfetch\s*\(|\/api\/v1|localStorage|from\s+["']@\/lib\/prisma/);
    expect(src).toContain("event.preventDefault()");
    expect(src).toContain("MutationObserver");
    expect(src).toContain("observer.disconnect()");
  });
  it("enforces icon-only accessible names and archive/delete distinction", () => {
    const html = renderToStaticMarkup(createElement(CtisIconButton, { label: "Arsipkan contoh", icon: "archive", intent: "archive" }));
    expect(html).toContain('aria-label="Arsipkan contoh"');
    expect(html).toContain('title="Arsipkan contoh"');
    expect(html).toContain('type="button"');
    expect(html).toContain("ctis-action--archive");
    expect(html).not.toContain("ctis-action--danger");
    const busy = renderToStaticMarkup(createElement(CtisIconButton, { label: "Memuat", icon: "refresh-cw", busy: true }));
    expect(busy).toContain("disabled");
    expect(busy).toContain('aria-busy="true"');
  });
  it("aliases existing theme sources and opts into V3 primitives without a competing palette", () => {
    const css = read("src/styles/tokens.css");
    expect(css).toContain("--ctis-ui-surface: var(--panel)");
    expect(css).toContain("--ctis-ui-control-height: var(--ctis-density-control, 42px)");
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    const primitive = read("src/styles/ctis-primitives.css");
    expect(primitive).toContain("var(--ctis-ui-touch-target)");
    expect(primitive).toContain("ctis-icon-action");
    expect(read("src/app/layout.tsx")).toContain('import "../styles/tokens.css"');
    expect(read("src/app/admin/ui-style-guide/ui-style-guide.css")).toContain("@media(max-width: 640px)");
  });
});
