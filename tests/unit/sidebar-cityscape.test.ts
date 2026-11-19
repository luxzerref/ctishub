import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("approved login cityscape reused in the workspace sidebar", () => {
  it("uses the existing login illustration rather than the old pixel-world artwork", () => {
    const sidebar = readFileSync(resolve("src/components/layout/sidebar.tsx"), "utf8");
    const login = readFileSync(resolve("src/app/login/page.tsx"), "utf8");
    const css = readFileSync(resolve("src/app/globals.css"), "utf8");

    expect(sidebar).toContain('src="/assets/login-cityscape.svg"');
    expect(sidebar).not.toContain('src="/assets/sidebar-world.svg"');
    expect(login).toContain("login-hero-cityscape");
    expect(css).toContain('background-image:url("/assets/login-cityscape.svg")');
    expect(css).toContain(".sidebar .pixel-vista img");
  });
});
