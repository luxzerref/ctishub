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
  it("uses a stable internal document URL when a registered identity is available", () => {
    expect(documentDetailHref("nda-pks", "old.pdf", "doc-123")).toBe("/documents/detail?document=doc-123");
    expect(documentDetailHref("sop", "renamed.pdf", "doc-123")).toBe("/documents/detail?document=doc-123");
  });
  it("shows Lihat only in file list and locates metadata/download/archive in profile", () => {
    expect(manager).toContain('documents-view-button');
    expect(manager).toContain('documentDetailHref(selected, file.name, file.registry?.id)');
    expect(manager).not.toContain("<DocumentFileActions");
    expect(manager).not.toContain("<DocumentRegistryEditor");
    expect(manager).not.toContain("documents-register-button");
    expect(detail).toContain("<DocumentFileActions");
    expect(detail).toContain('showPreview={false}');
    expect(detail).toContain("<DocumentRegistryEditor");
    expect(detail).toContain("<DocumentPdfPreview");
  });
  it("keeps linked file records separate from formal NDA approvals", () => {
    expect(stakeholder).toContain('label: "NDA & Persetujuan"');
    expect(stakeholder).toContain('label: "Dokumen"');
    expect(stakeholder).toContain("StakeholderLinkedDocuments");
    expect(stakeholder).toContain("<StakeholderNdaSelection");
    expect(stakeholder).not.toContain("<DocumentNdaFields");
    const selection = readFileSync("src/components/stakeholders/stakeholder-nda-selection.tsx", "utf8");
    expect(selection).toContain('doc.folder_key === "nda-pks"');
    expect(detail).not.toContain("<DocumentNdaEditor");
    const registryEditor = readFileSync("src/components/documents/document-registry-editor.tsx", "utf8");
    expect(registryEditor).toContain("<DocumentNdaEditor");
    expect(registryEditor.match(/<form\b/g)).toHaveLength(1);
    const documentEditor = readFileSync("src/components/documents/document-nda-editor.tsx", "utf8");
    expect(documentEditor).toContain("<DocumentNdaFields");
    expect(documentEditor).not.toMatch(/<form\b/);
    const fields = readFileSync("src/components/stakeholders/stakeholder-related-forms.tsx", "utf8").split("export function DocumentNdaFields")[1].split("export function StakeholderIpAssetForm")[0];
    expect(fields).not.toContain("<MutationForm");
    expect(registryEditor).toContain('"/api/v1/documents/registry/nda"');
    expect(documentEditor).toContain("record.document_id === documentId || !record.document_id");
  });
});
