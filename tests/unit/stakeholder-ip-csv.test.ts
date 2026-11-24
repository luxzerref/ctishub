import { describe, expect, it } from "vitest";

import {
  IP_CSV_TEMPLATE, MAX_IP_CSV_ROWS, IpWhitelistCsvError, parseIpWhitelistCsv,
} from "@/modules/stakeholders/ip-whitelist-csv";

describe("Stakeholder whitelist CSV upload", () => {
  it("requires IP only, auto-fills a neutral inventory label", () => {
    expect(parseIpWhitelistCsv("ip_cidr\n192.0.2.12\n2001:db8::1"))
      .toEqual([
        { ip_cidr: "192.0.2.12", label: "IP 192.0.2.12" },
        { ip_cidr: "2001:db8::1", label: "IP 2001:db8::1" },
      ]);
    expect(IP_CSV_TEMPLATE).toContain("ip_cidr,label");
  });
  it("supports a UTF-8 BOM and quoted commas or line breaks", () => {
    expect(parseIpWhitelistCsv('\uFEFFip_cidr,label,notes\r\n192.0.2.5,"Gateway, QA","Line 1\nLine 2"'))
      .toEqual([{ ip_cidr: "192.0.2.5", label: "Gateway, QA", notes: "Line 1\nLine 2" }]);
  });
  it("does not accept approval columns or duplicate IPs", () => {
    expect(() => parseIpWhitelistCsv("ip_cidr,status\n192.0.2.1,approved"))
      .toThrow(IpWhitelistCsvError);
    expect(() => parseIpWhitelistCsv("ip_cidr\n192.0.2.1\n192.0.2.1"))
      .toThrow(IpWhitelistCsvError);
    expect(() => parseIpWhitelistCsv("ip_cidr,label\n192.0.2.3"))
      .toThrow(IpWhitelistCsvError);
  });
  it("limits imports and requires a non-empty header and body", () => {
    expect(() => parseIpWhitelistCsv("label\nTest")).toThrow(IpWhitelistCsvError);
    expect(() => parseIpWhitelistCsv("ip_cidr\n")).toThrow(IpWhitelistCsvError);
    const ips = Array.from({ length: MAX_IP_CSV_ROWS + 1 }, (_, i) => "192.0.2." + i);
    expect(() => parseIpWhitelistCsv("ip_cidr\n" + ips.join("\n")))
      .toThrow(IpWhitelistCsvError);
  });
});
