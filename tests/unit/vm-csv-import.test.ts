import { describe, expect, it } from "vitest";

import {
  MAX_VM_CSV_ROWS, VM_CSV_TEMPLATE, VmCsvError, parseVmCsv,
} from "@/modules/infrastructure/vm-assets/csv";

describe("Small safe VM CSV import format", () => {
  it("accepts name alone and legacy inventory codes, with default status", () => {
    expect(parseVmCsv("asset_code,name\nQA-VM-1,Contoh VM\n")).toEqual([
      { asset_code: "QA-VM-1", name: "Contoh VM", status: "running" },
    ]);
    expect(VM_CSV_TEMPLATE).toBe("name,hostname,ip_address,status\n");
    expect(parseVmCsv("name\nNo code")).toEqual([{ name: "No code", status: "running" }]);
  });
  it("parses quoted commas and quoted line breaks without spreadsheet formulas", () => {
    expect(parseVmCsv('asset_code,name,notes\r\nQA-VM-2,"VM, Demo","Catatan\nBaru"\r\n'))
      .toEqual([{ asset_code: "QA-VM-2", name: "VM, Demo", notes: "Catatan\nBaru", status: "running" }]);
  });
  it("normalizes numeric vCPU while rejecting invalid rows and secret columns", () => {
    expect(parseVmCsv("asset_code,name,v_cpu\nQA-VM-3,Contoh,4"))
      .toMatchObject([{ v_cpu: 4 }]);
    expect(() => parseVmCsv("asset_code,name,password\nQA-VM-4,Demo,secret"))
      .toThrow(VmCsvError);
    expect(() => parseVmCsv("asset_code,name\nDUP,VM\ndup,VM 2"))
      .toThrow(VmCsvError);
    expect(() => parseVmCsv("asset_code,name\nQA-VM-5"))
      .toThrow(VmCsvError);
  });
  it("enforces the bounded batch and template requirements", () => {
    expect(() => parseVmCsv("hostname\nvm01")).toThrow(VmCsvError);
    expect(() => parseVmCsv("name,hostname\nVM A,HOST01\nVM B,host01")).toThrow(VmCsvError);
    const lines = Array.from({ length: MAX_VM_CSV_ROWS + 1 }, (_, i) =>
      "QA-" + i + ",Contoh " + i);
    expect(() => parseVmCsv("asset_code,name\n" + lines.join("\n"))).toThrow(VmCsvError);
  });
});
