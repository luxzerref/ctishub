import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {},
}));
import { parseStakeholderListQuery, StakeholderQueryError } from "@/modules/stakeholders/read";

describe("Stakeholder Profile V2 list filters", () => {
  it("accepts the ORG, ownership, and subsector codes independently", () => {
    const query = parseStakeholderListQuery(new URLSearchParams(
      "stakeholder_type=ORG004&ownership_type=OWN003&industry_subsector=SUB002002",
    ));
    expect(query).toMatchObject({
      stakeholderType: "ORG004",
      ownershipType: "OWN003",
      industrySubsector: "SUB002002",
    });
  });

  it("keeps the additional optional filters empty when omitted", () => {
    const query = parseStakeholderListQuery(new URLSearchParams("page=1"));
    expect(query).toMatchObject({
      stakeholderType: null,
      ownershipType: null,
      industrySubsector: null,
    });
  });

  it.each([
    "stakeholder_type=ORG004%2Finvalid",
    "ownership_type=OWN003%20invalid",
    "industry_subsector=SUB%2Finvalid",
  ])("rejects invalid filter syntax: %s", (search) => {
    expect(() => parseStakeholderListQuery(new URLSearchParams(search)))
      .toThrow(StakeholderQueryError);
  });
});
