import { describe, expect, it } from "vitest";

import { resolveWhitelistStatus } from "@/modules/stakeholders/whitelist-status";

const now = new Date("2026-11-24T00:00:00.000Z");

describe("Status whitelist is never inferred from an IP upload alone", () => {
  it("separates pending, approved, overdue and rejected", () => {
    expect(resolveWhitelistStatus({ status: "pending", validUntil: null }, now)).toBe("pending");
    expect(resolveWhitelistStatus({ status: "approved", validUntil: null }, now)).toBe("approved");
    expect(resolveWhitelistStatus({ status: "approved", validUntil: new Date("2026-11-23") }, now)).toBe("expired");
    expect(resolveWhitelistStatus({ status: "approved", validUntil: new Date("2026-12-01") }, now)).toBe("approved");
    expect(resolveWhitelistStatus({ status: "rejected", validUntil: null }, now)).toBe("rejected");
    expect(resolveWhitelistStatus(null, now)).toBe("not_requested");
  });
  it("does not claim an unknown status was approved", () => {
    expect(resolveWhitelistStatus({ status: "revoked", validUntil: null }, now)).not.toBe("approved");
  });
});
