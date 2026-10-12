import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const projectRoot = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));

describe("QUESTBOARD visual migration", () => {
  it("retains the source palette, responsive shell selectors, and local SVG assets", () => {
    const stylesheet = readFileSync(path.join(projectRoot, "src/app/globals.css"), "utf8");

    expect(stylesheet).toContain("--bg:#090b21");
    expect(stylesheet).toContain("--purple:#b391ff");
    expect(stylesheet).toContain(".app-shell");
    expect(stylesheet).toContain(".sidebar");
    expect(stylesheet).toContain(".topbar");
    expect(stylesheet).toContain(".kpi-card");
    expect(stylesheet).toContain("@media (max-width:640px)");
    expect(existsSync(path.join(projectRoot, "public/assets/cosmic-city.svg"))).toBe(true);
    expect(existsSync(path.join(projectRoot, "public/assets/sidebar-world.svg"))).toBe(true);
    expect(existsSync(path.join(projectRoot, "public/assets/system-map.svg"))).toBe(true);
  });
});
