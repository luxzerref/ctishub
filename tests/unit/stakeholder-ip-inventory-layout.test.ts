import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const infra = readFileSync("src/app/infrastructure/page.tsx", "utf8");
const profile = readFileSync("src/components/stakeholders/stakeholder-detail.tsx", "utf8");
const uploader = readFileSync("src/components/stakeholders/stakeholder-ip-csv-upload.tsx", "utf8");
const api = readFileSync("src/app/api/v1/infrastructure/stakeholder-ip-assets/route.ts", "utf8");
const service = readFileSync("src/modules/infrastructure/stakeholder-ip-assets.ts", "utf8");
const inventory = readFileSync("src/components/infrastructure/stakeholder-ip-inventory.tsx", "utf8");

describe("One whitelist data source, two screens", () => {
  it("adds Aset Stakeholder beside the original VM inventory", () => {
    expect(infra).toContain('href="/infrastructure?view=stakeholder-assets"');
    expect(infra).toContain("<StakeholderIpInventory");
    expect(infra).toContain("<VmInventory");
    expect(infra).toContain('requireServerPermission("stakeholder-ip:read")');
  });
  it("imports IP CSV from a stakeholder profile without uploading to Nextcloud", () => {
    expect(profile).toContain("<StakeholderIpCsvUpload stakeholderId={id} onImported={retryAssets} />");
    expect(uploader).toContain('ip-assets/import');
    expect(uploader).toContain("Status Disetujui harus berasal dari keputusan whitelist resmi");
    expect(uploader).not.toContain('nextcloud/upload');
  });
  it("protects the aggregate IP list and links records to stakeholder profiles", () => {
    expect(api).toContain('"infrastructure:read", "stakeholders:read", "stakeholder-ip:read"');
    expect(api).toContain('Cache-Control": "private, no-store"');
    expect(service).toContain("prisma.stakeholderIpAsset.findMany");
    expect(service).toContain("resolveWhitelistStatus(last, now)");
    expect(inventory).toContain("row.stakeholder.id");
    expect(inventory).toContain("row.whitelist_status");
  });
});
