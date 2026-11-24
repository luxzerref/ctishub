import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { documentDetailHref } from "@/modules/documents/detail-links";

const manager = readFileSync("src/components/documents/document-file-manager.tsx", "utf8");
const detail = readFileSync("src/components/documents/document-detail.tsx", "utf8");
const stakeholder = readFileSync("src/components/stakeholders/stakeholder-detail.tsx", "utf8");

describe("Documents show a single list action with a full profile", () => {
  it("encodes folder and filename into a route only, never a provider URL", () => {
    const href = documentDetailHref("nda-pks", "NDA Kementan_signed (1).pdf");
    expect(href).toContain("/documents/detail?folder=nda-pks&file=NDA%20Kementan");
    expect(href).not.toContain("drive.bssn.go.id");
    expect(href).not.toContain("password");
  });
  it("shows Lihat only in file list and locates metadata/download/archive in profile", () => {
    expect(manager).toContain('documents-view-button');
    expect(manager).toContain('documentDetailHref(selected, file.name)');
    expect(manager).not.toContain("<DocumentFileActions");
    expect(manager).not.toContain("<DocumentRegistryEditor");
    expect(manager).not.toContain("documents-register-button");
    expect(detail).toContain("<DocumentFileActions");
    expect(detail).toContain('showPreview={false}');
    expect(detail).toContain("<DocumentRegistryEditor");
    expect(detail).toContain('documentFileUrl(folderKey, file.name, "preview")');
  });
  it("keeps linked file records separate from formal NDA approvals", () => {
    expect(stakeholder).toContain('label: "NDA & Persetujuan"');
    expect(stakeholder).toContain('label: "Dokumen"');
    expect(stakeholder).toContain("StakeholderLinkedDocuments");
    expect(stakeholder).toContain('doc.folder_key === "nda-pks"');
  });
});
