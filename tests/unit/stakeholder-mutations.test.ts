import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import {
  parseStakeholderMutation,
  StakeholderMutationError,
} from "@/modules/stakeholders/mutations";

describe("stakeholder mutation validation", () => {
  it("accepts a valid create payload and maps fields to Prisma conventions", () => {
    expect(parseStakeholderMutation({
      code: "ORG-ALPHA",
      name: "  Synthetic Organization ",
      status: "interested",
      sector_id: "sector-id",
      pic_name: "Demo PIC",
      submitted_at: "2026-10-14",
    })).toEqual({
      code: "ORG-ALPHA",
      name: "Synthetic Organization",
      status: "interested",
      sectorId: "sector-id",
      picName: "Demo PIC",
      submittedAt: new Date("2026-10-14T00:00:00.000Z"),
    });
  });

  it("accepts year-only stakeholder dates and compares chronology by year", () => {
    expect(parseStakeholderMutation({
      code: "ORG-ALPHA", name: "Example", status: "active",
      submitted_at: "2023", implemented_at: "2023",
    })).toMatchObject({
      submittedAt: new Date("2023-01-01T00:00:00.000Z"),
      implementedAt: new Date("2023-01-01T00:00:00.000Z"),
    });
    expect(parseStakeholderMutation({
      submitted_at: "2023-09-27", implemented_at: "2023",
    }, true)).toMatchObject({
      submittedAt: new Date("2023-09-27T00:00:00.000Z"),
      implementedAt: new Date("2023-01-01T00:00:00.000Z"),
    });
    expect(() => parseStakeholderMutation({
      submitted_at: "2025", implemented_at: "2024",
    }, true)).toThrowError(expect.objectContaining({ code: "INVALID_DATE_ORDER" }));
  });

  it("records whether a date came from YYYY or YYYY-MM-DD", () => {
    expect(parseStakeholderMutation({
      submitted_at: "2023", implemented_at: "2023-09-27",
    }, true)).toMatchObject({
      submittedAtYearOnly: true,
      submittedAt: new Date("2023-01-01T00:00:00.000Z"),
      implementedAt: new Date("2023-09-27T00:00:00.000Z"),
    });
    const exactJanuary = parseStakeholderMutation({ submitted_at: "2023-01-01" }, true);
    expect(exactJanuary.submittedAtYearOnly).toBeUndefined();
  });

  it("compares precise dates within the same year while allowing year-only dates", () => {
    expect(() => parseStakeholderMutation({
      submitted_at: "2023-09-27", implemented_at: "2023-09-26",
    }, true)).toThrowError(expect.objectContaining({ code: "INVALID_DATE_ORDER" }));
    expect(parseStakeholderMutation({
      submitted_at: "2023-09-27", implemented_at: "2023",
    }, true)).toMatchObject({ implementedAtYearOnly: true });
    expect(parseStakeholderMutation({
      submitted_at: "2023", implemented_at: "2023-01-01",
    }, true)).toMatchObject({ submittedAtYearOnly: true });
  });

  it("rejects invalid year strings and preserves validation of legacy dates", () => {
    for (const invalid of ["23", "2023-1-1", "abcd", "0999", "202a"]) {
      expect(() => parseStakeholderMutation({ submitted_at: invalid }, true))
        .toThrowError(expect.objectContaining({ code: "INVALID_FIELD" }));
    }
  });

  it("allows nullable fields to be explicitly cleared in a partial update", () => {
    expect(parseStakeholderMutation({ sector_id: null, notes: null }, true)).toEqual({
      sectorId: null,
      notes: null,
    });
  });

  it.each([
    [{ name: "Missing code and status" }, "REQUIRED_FIELD"],
    [{ code: "X", name: "Unsupported code", status: "active" }, "INVALID_FIELD"],
    [{ code: "ORG-ALPHA", name: "Example", status: "approved" }, "INVALID_FIELD"],
    [{ code: "ORG-ALPHA", name: "Example", status: "active", is_demo: true }, "INVALID_FIELD"],
    [{ code: "ORG-ALPHA", name: "Example", status: "active", submitted_at: "2026-02-30" }, "INVALID_FIELD"],
    [{ code: "ORG-ALPHA", name: "Example", status: "active", website: "javascript:alert(1)" }, "INVALID_FIELD"],
    [{ code: "ORG-ALPHA", name: "Example", status: "active", submitted_at: "2026-10-15", implemented_at: "2026-10-14" }, "INVALID_DATE_ORDER"],
  ])("rejects invalid stakeholder data", (input, code) => {
    expect(() => parseStakeholderMutation(input)).toThrowError(
      expect.objectContaining({ code }),
    );
  });

  it("rejects empty partial updates", () => {
    expect(() => parseStakeholderMutation({}, true)).toThrowError(
      expect.objectContaining({ code: "EMPTY_UPDATE" }),
    );
  });

  it("rejects a malformed request body", () => {
    expect(() => parseStakeholderMutation(null)).toThrowError(StakeholderMutationError);
  });
});
