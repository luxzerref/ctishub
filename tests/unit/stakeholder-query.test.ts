import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { parseStakeholderListQuery, StakeholderQueryError } from "@/modules/stakeholders/read";

describe("Stakeholder list query validation", () => {
  it("parses supported paging, search, sector, and sort fields", () => {
    expect(
      parseStakeholderListQuery(
        new URLSearchParams("page=2&page_size=10&search=example&sector_id=clx123&sort=updated_at&order=desc"),
      ),
    ).toEqual({
      page: 2,
      pageSize: 10,
      search: "example",
      sectorId: "clx123",
      stakeholderType: null,
      ownershipType: null,
      industrySubsector: null,
      stakeholderStatus: null,
      implementationStageId: null,
      ndaStatus: null,
      includeArchived: false,
      sort: "updated_at",
      order: "desc",
    });
  });

  it.each([
    ["page=0", "page"],
    ["page_size=101", "page_size"],
    ["search=" + "x".repeat(161), "search"],
    ["sort=submitted_at", "sort"],
    ["order=random", "order"],
    ["sector_id=not/a/cuid", "sector_id"],
    ["implementation_year=2026", "implementation_year"],
    ["include_archived=1", "include_archived"],
  ])("rejects unsupported or invalid query %s", (query, field) => {
    expect(() => parseStakeholderListQuery(new URLSearchParams(query))).toThrowError(
      expect.objectContaining<Partial<StakeholderQueryError>>({ field }),
    );
  });

  it("defaults to stakeholder registration code ascending when no sort was provided", () => {
    expect(parseStakeholderListQuery(new URLSearchParams())).toMatchObject({
      sort: "code",
      order: "asc",
    });
    expect(parseStakeholderListQuery(new URLSearchParams("sort=status&order=desc"))).toMatchObject({
      sort: "status",
      order: "desc",
    });
  });

  it.each([20, 50, 100])("supports %s stakeholder rows per page", (pageSize) => {
    const query = parseStakeholderListQuery(
      new URLSearchParams(`page=1&page_size=${pageSize}`),
    );
    expect(query.pageSize).toBe(pageSize);
    expect(query.sort).toBe("code");
    expect(query.order).toBe("asc");
  });

  it("keeps the backend page-size limit at 100", () => {
    expect(() => parseStakeholderListQuery(new URLSearchParams("page_size=101")))
      .toThrowError(expect.objectContaining({ field: "page_size" }));
  });

  it("requires a supported archive-view flag", () => {
    expect(parseStakeholderListQuery(new URLSearchParams("include_archived=true"))).toMatchObject({
      includeArchived: true,
    });
  });

  it("accepts the dashboard's explicit unassigned-sector filter", () => {
    expect(parseStakeholderListQuery(new URLSearchParams("sector_id=__unassigned__"))).toMatchObject({
      sectorId: "__unassigned__",
    });
  });
});
