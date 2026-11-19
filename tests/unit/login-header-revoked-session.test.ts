import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-auth/react", () => ({ useSession: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname: vi.fn() }));
vi.mock("next/image", () => ({
  default: () => createElement("span", { "data-qa-avatar": "true" }),
}));
vi.mock("@/components/auth/logout-button", () => ({
  LogoutButton: () => createElement("span", { "data-qa-logout": "true" }),
}));
vi.mock("@/components/theme/theme-controls", () => ({
  ThemeControls: () => null,
}));
vi.mock("@/components/ui/icon", () => ({
  Icon: ({ name }: { name: string }) => createElement("span", { "data-icon": name }),
}));

import { useSession } from "next-auth/react";
import { usePathname } from "next/navigation";

import { Topbar } from "@/components/layout/topbar";

function renderTopbar(pathname: string, authenticated: boolean): string {
  vi.mocked(usePathname).mockReturnValue(pathname);
  vi.mocked(useSession).mockReturnValue({
    status: authenticated ? "authenticated" : "unauthenticated",
    data: authenticated
      ? { user: { name: "QA Audit Tester", email: "qa-auditor@example.invalid" } }
      : null,
  } as ReturnType<typeof useSession>);
  return renderToStaticMarkup(
    createElement(Topbar, {
      drawerOpen: false,
      isMobile: false,
      menuButtonRef: { current: null },
      onMenuClick: () => undefined,
    }),
  );
}

describe("Login header after a revoked QA session", () => {
  beforeEach(() => vi.clearAllMocks());

  it("hides the cached account identity on /login even while NextAuth reports an old JWT", () => {
    const html = renderTopbar("/login", true);
    expect(html).toContain("Masuk");
    expect(html).toContain("Akun internal");
    expect(html).not.toContain("QA Audit Tester");
    expect(html).not.toContain("data-qa-logout");
  });

  it("shows the account on an authenticated workspace page", () => {
    const html = renderTopbar("/admin", true);
    expect(html).toContain("QA Audit Tester");
    expect(html).toContain("data-qa-logout");
  });

  it("does not expose a cached account to an unauthenticated visitor", () => {
    const html = renderTopbar("/login", false);
    expect(html).toContain("Masuk");
    expect(html).not.toContain("QA Audit Tester");
  });
});
