import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const list = readFileSync(resolve("src/components/stakeholders/stakeholder-list.tsx"), "utf8");
const icons = readFileSync(resolve("src/components/ui/icon.tsx"), "utf8");
const css = readFileSync(resolve("src/app/globals.css"), "utf8");

describe("Stakeholder directory polish without fabricated data", () => {
  it("keeps actions permission-gated with familiar icons", () => {
    expect(list).toContain("{canCreate || canBulkUpdate ? (");
    expect(list).toContain("{canCreate ? (");
    expect(list).not.toContain("<StakeholderImportForm");
    expect(list).toContain("{canBulkUpdate ? (");
    expect(list).toContain("{bulkOpen && canBulkUpdate ? (");
    expect(list).toContain('icon={createOpen ? "arrow-left" : "plus"}');
    expect(list).toContain('<CtisButton intent={createOpen ? "neutral" : "save"}');
    expect(list).toContain('<CtisButton intent={bulkOpen ? "neutral" : "edit"}');
    expect(icons).toContain('plus: "M12 5v14M5 12h14"');
    expect(icons).toContain('upload: "M12 16V3');
  });

  it("derives sector distribution and pagination from API response", () => {
    expect(list).toContain("result?.summary.sectors.reduce(");
    expect(list).toContain("(sector.count / sectorTotal) * 100");
    expect(list).toContain('className="stakeholder-sector-stack"');
    expect(list).toContain('className="stakeholder-sector-legend"');
    expect(list).toContain("result.meta.total");
    expect(list).toContain("<CtisPagination");
    expect(list).toContain("onPageChange={setPage}");
    const pagination = readFileSync(resolve("src/components/ui/ctis-pagination.tsx"), "utf8");
    expect(pagination).toContain("onPageChange(number)");
    expect(pagination).toContain("aria-current={number === page");
    expect(list).not.toContain("156 stakeholder");
  });

  it("keeps the two-line identity and soft archive controls", () => {
    expect(list).toContain("<StakeholderNameCell");
    expect(list).toContain("<SectorBadge sector={stakeholder.sector} />");
    expect(list).toContain('label={`Arsipkan ${stakeholder.name} (bukan hapus permanen)`}');
    expect(css).toContain("PR-G: visual polish for Stakeholder");
    expect(css).toContain(".stakeholder-sector-legend");
  });
});
