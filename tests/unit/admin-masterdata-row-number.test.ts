import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("Master Data row numbers", () => {
  it.each([
    ["Sektor", "sector-management.tsx", "visibleSectors", "sector"],
    ["Pilihan Formulir", "reference-management.tsx", "visibleRows", "row"],
  ])("numbers visible %s rows after search, filter, and sort", (_title, filename, collection, item) => {
    const source = readFileSync(resolve("src/components/admin", filename), "utf8");
    expect(source).toContain('<th className="admin-row-number" scope="col">No.</th>');
    expect(source).toContain(`{${collection}.map((${item}, index) => (`);
    expect(source).toContain('<td className="admin-row-number" data-label="No.">{index + 1}</td>');
    expect(source).toContain(
      source.includes("Master Data — Pilihan Formulir")
        ? 'colSpan={category === "industry_subsector" ? 6 : 5}'
        : "colSpan={6}",
    );
  });
});
