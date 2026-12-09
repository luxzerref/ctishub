import { describe, expect, it, vi } from "vitest";

// Ordering and query validation are pure checks; no test database is needed.
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { buildOrderBy, parseStakeholderListQuery } from "@/modules/stakeholders/read";

describe("Directory implementation date ordering", () => {
  it.each(["asc", "desc"] as const)("orders in the database with missing dates last (%s)", order => {
    const query = parseStakeholderListQuery(new URLSearchParams("sort=implemented_at&order=" + order + "&page=2&page_size=20"));
    expect(query).toMatchObject({ sort: "implemented_at", order, page: 2, pageSize: 20 });
    expect(buildOrderBy(query)).toEqual([
      { implementedAt: { sort: order, nulls: "last" } }, { name: "asc" }, { id: "asc" },
    ]);
  });
  it("preserves the existing API defaults and explicit name ordering for other clients", () => {
    const query = parseStakeholderListQuery(new URLSearchParams());
    expect(query).toMatchObject({ sort: "name", order: "asc" });
    expect(buildOrderBy(query)).toEqual([{ name: "asc" }, { id: "asc" }]);
  });
  it("rejects unsupported sort fields and directions", () => {
    expect(() => parseStakeholderListQuery(new URLSearchParams("sort=bad"))).toThrow();
    expect(() => parseStakeholderListQuery(new URLSearchParams("sort=implemented_at&order=bad"))).toThrow();
  });
});
