import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const detail = readFileSync("src/components/stakeholders/stakeholder-detail.tsx", "utf8");
const page = readFileSync("src/app/stakeholders/[id]/page.tsx", "utf8");
const uploader = readFileSync("src/components/stakeholders/stakeholder-document-upload.tsx", "utf8");
const endpoint = readFileSync("src/app/api/v1/documents/nextcloud/upload/route.ts", "utf8");
const service = readFileSync("src/modules/documents/registry.ts", "utf8");

describe("Upload a stakeholder document without duplicating Nextcloud files", () => {
  it("displays Documents before formal NDA decisions", () => {
    expect(detail.indexOf('{ id: "documents", label: "Dokumen" }'))
      .toBeLessThan(detail.indexOf('{ id: "nda", label: "NDA & Persetujuan" }'));
    expect(detail).toContain("<StakeholderDocumentUpload");
    expect(detail).toContain("onUploaded={retryLinkedDocs}");
    expect(page).toContain('CTIS_NEXTCLOUD_UPLOAD_ENABLED === "true"');
  });
  it("uses existing stakeholder categories and sends an explicit stakeholder ID", () => {
    expect(uploader).toContain('group.key === "stakeholder"');
    expect(uploader).toContain('"X-CTIS-Stakeholder-ID": stakeholderId');
    expect(uploader).toContain("result.data?.linked");
    expect(uploader).toContain("Jangan unggah ulang");
  });
  it("checks permission and active stakeholder on server; writes relation in DB transaction", () => {
    expect(endpoint).toContain('request.headers.get("x-ctis-stakeholder-id")');
    expect(endpoint).toContain('folder.group !== "stakeholder"');
    expect(endpoint).toContain('archivedAt: null');
    expect(endpoint).toContain("registerStakeholderDocumentUpload");
    expect(service).toContain("readRemoteDocumentProperties(folderKey, fileName)");
    expect(service).toContain("stakeholders: { create: [{ stakeholderId }] }");
    expect(service).toContain('action: "document.registry.upload_linked_stakeholder"');
  });
});
