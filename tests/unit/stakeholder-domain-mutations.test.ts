import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import {
  parseIpAssetInput,
  parseMilestoneInput,
  parseNdaInput,
  StakeholderDomainMutationError,
} from "@/modules/stakeholders/domain-mutations";

describe("Stakeholder domain mutation validation", () => {
  it("accepts IPv4 and IPv6 addresses with valid CIDR prefixes", () => {
    expect(parseIpAssetInput({
      ip_cidr: "192.0.2.0/24",
      label: "Synthetic address",
      domain_name: "service.example.com",
    })).toMatchObject({
      ipCidr: "192.0.2.0/24",
      label: "Synthetic address",
      domainName: "service.example.com",
    });
    expect(parseIpAssetInput({ ip_cidr: "2001:db8::/32", label: "Synthetic IPv6" }).ipCidr)
      .toBe("2001:db8::/32");
  });

  it.each([
    "192.0.2.1/33",
    "198.51.100.0/24/1",
    "not-an-ip",
    "2001:db8::/129",
  ])("rejects invalid IP/CIDR %s", (ip_cidr) => {
    expect(() => parseIpAssetInput({ ip_cidr, label: "Synthetic" })).toThrowError(
      expect.objectContaining({ field: "ip_cidr" }),
    );
  });

  it("rejects malformed domains and disallows arbitrary active content", () => {
    expect(() => parseIpAssetInput({
      ip_cidr: "192.0.2.1",
      label: "Synthetic",
      domain_name: "bad domain.example",
    })).toThrowError(expect.objectContaining({ field: "domain_name" }));
    expect(() => parseIpAssetInput({
      ip_cidr: "192.0.2.1",
      label: "Synthetic",
      url: "javascript:alert(1)",
    })).toThrowError(expect.objectContaining({ code: "INVALID_FIELD" }));
  });

  it("keeps NDA numbering user-supplied and validates validity date order", () => {
    expect(parseNdaInput({
      nda_number: "Operator supplied identifier",
      effective_at: "2026-01-01",
      expires_at: "2027-01-01",
    })).toMatchObject({
      ndaNumber: "Operator supplied identifier",
      effectiveAt: new Date("2026-01-01T00:00:00.000Z"),
      expiresAt: new Date("2027-01-01T00:00:00.000Z"),
    });
    expect(() => parseNdaInput({
      nda_number: "Reference",
      effective_at: "2027-01-01",
      expires_at: "2026-01-01",
    })).toThrowError(expect.objectContaining({ code: "INVALID_DATE_ORDER" }));
  });

  it("accepts custom milestones without encoding official SOP stages", () => {
    expect(parseMilestoneInput({
      title: "Synthetic milestone",
      status: "planned",
      due_at: "2026-11-01",
    })).toMatchObject({ title: "Synthetic milestone", status: "planned" });
    expect(() => parseMilestoneInput({
      title: "Official stage",
      status: "completed",
    })).toThrowError(StakeholderDomainMutationError);
  });
});
