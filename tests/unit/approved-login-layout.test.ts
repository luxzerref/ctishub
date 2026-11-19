import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: vi.fn(),
}));
vi.mock("next/image", () => ({
  default: ({ alt }: { alt: string }) => createElement("img", { alt }),
}));
vi.mock("next-auth/react", () => ({
  signIn: vi.fn(),
}));

import { usePathname } from "next/navigation";

import { AppShell } from "@/components/layout/app-shell";
import { LoginForm } from "@/components/auth/login-form";
import LoginPage from "@/app/login/page";

describe("approved standalone JUSTCTIS HUB v1.0 login", () => {
  beforeEach(() => vi.clearAllMocks());

  it("renders the approved copy, branding, form, and restricted access notice", async () => {
    const page = await LoginPage({});
    const html = renderToStaticMarkup(page);
    expect(html).toContain("login-page");
    expect(html).toContain("login-hero-cityscape");
    expect(html).toContain("Justified &amp; Targeted");
    expect(html).toContain("Cyber Threat Information");
    expect(html).toContain("Sharing");
    expect(html).toContain("v1.0");
    expect(html).toContain("Masuk ke JUST");
    expect(html).toContain("CTIS");
    expect(html).toContain("HUB");
    expect(html).toContain("nama@ctis.go.id");
    expect(html).toContain("Masukkan kata sandi");
    expect(html).toContain("Akses terbatas khusus personil tim Cyber Threat Intelligence (CTI)");
    expect(html).toContain("Direktorat Deteksi Ancaman Siber");
    expect(html).toContain("© 2026 CTIS");
    expect(html).not.toContain("Lupa kata sandi");
    expect(html).not.toContain("Manajemen Stakeholder");
    expect(html).not.toContain("Kegiatan &amp; Tim");
  });

  it("shows the session-expiry alert inside the approved login card", async () => {
    const page = await LoginPage({
      searchParams: Promise.resolve({ reason: "access-changed" }),
    });
    const html = renderToStaticMarkup(page);
    expect(html).toContain("login-session-notice");
    expect(html).toContain("Sesi sebelumnya telah berakhir");
    expect(html).toContain("Masuk ke JUST");
  });

  it("renders accessible email/password inputs and a password reveal control", () => {
    const html = renderToStaticMarkup(createElement(LoginForm));
    expect(html).toContain('name="email"');
    expect(html).toContain('name="password"');
    expect(html).toContain('type="password"');
    expect(html).toContain('autocomplete="username"');
    expect(html).toContain("Tampilkan kata sandi");
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain('type="submit"');
  });

  it("does not render any workspace navigation on /login", () => {
    vi.mocked(usePathname).mockReturnValue("/login");
    const html = renderToStaticMarkup(createElement(
      AppShell,
      null,
      createElement("div", null, "login content"),
    ));
    expect(html).toContain('class="login-route-main"');
    expect(html).toContain("login content");
    expect(html).not.toContain('class="app-shell"');
    expect(html).not.toContain("Navigasi utama CTIS");
    expect(html).not.toContain("topbar-actions");
    expect(html).not.toContain("Breadcrumbs");
  });
});
