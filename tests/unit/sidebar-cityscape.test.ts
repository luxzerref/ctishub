import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("workspace cyber network illustration", () => {
  it("replaces sidebar cityscape with theme-aware inline SVG without changing login artwork", () => {
    const sidebar = readFileSync(resolve("src/components/layout/sidebar.tsx"), "utf8");
    const art = readFileSync(resolve("src/components/ui/cyber-network-illustration.tsx"), "utf8");
    const login = readFileSync(resolve("src/app/login/page.tsx"), "utf8");
    const css = readFileSync(resolve("src/app/globals.css"), "utf8");
    expect(sidebar).toContain("<CyberNetworkIllustration />");
    expect(sidebar).not.toContain('src="/assets/login-cityscape.svg"');
    expect(sidebar).not.toContain('src="/assets/sidebar-world.svg"');
    expect(art).toContain("<svg");
    expect(art).toContain('aria-hidden="true"');
    expect(art).toContain("<circle");
    expect(art).toContain('stroke="var(--circuit-blue)"');
    expect(art).toContain('stroke="var(--circuit-ink)"');
    expect(art).toContain('viewBox="0 0 620 620"');
    expect(art).toContain('preserveAspectRatio="xMidYMax meet"');
    expect(art).toContain("cyberFeatherContours");
    expect(art).toContain("cyberFeatherMesh");
    expect(art).toContain("cyberFeatherTraces");
    expect(art).toContain("cyberFeatherPads");
    expect(art).toContain("cyberFeatherInnerPads");
    expect(art).toContain('fill="var(--circuit-pad)"');
    expect(art).not.toContain("<image");
    expect(css).toContain("--circuit-blue:var(--menu-accent)");
    expect(css).toContain("--circuit-ink:var(--menu-accent)");
    expect(css).not.toContain("rgba(5,189,212,.18)");
    expect(sidebar).not.toContain('className="status-tile"');
    expect(login).toContain("login-hero-cityscape");
    expect(css).toContain('background-image:url("/assets/login-cityscape.svg")');
    expect(css).toContain(".cyber-network-panel");
  });
});
