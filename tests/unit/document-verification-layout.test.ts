import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const detail = readFileSync("src/components/documents/document-detail.tsx", "utf8");
const profile = readFileSync("src/app/documents/detail/page.tsx", "utf8");
const api = readFileSync("src/app/api/v1/documents/nextcloud/verify/route.ts", "utf8");

describe("Separate stakeholder linking from Nextcloud file identity", () => {
  it("shows linked stakeholders independently of unverified provider status", () => {
    expect(detail).toContain('"File: Belum Diverifikasi"');
    expect(detail).toContain('"Relasi: " + registry.stakeholders.length');
    expect(detail).toContain('registry.stakeholders.map');
    expect(detail).toContain('title={canVerifyFile');
    expect(detail).toContain('Periksa identitas satu file langsung ke Nextcloud; tidak membaca seluruh folder');
    expect(detail).toContain('Indeks dokumen belum aktif di server QA.');
  });
  it("makes single-file verification opt-in only with indexed registered documents", () => {
    expect(profile).toContain('indexEnabled: process.env.CTIS_DOCUMENT_INDEX_ENABLED === "true"');
    expect(detail).toContain('registryScopes.indexEnabled === true');
    expect(detail).toContain('file?.registry_status === "unverified"');
    expect(detail).toContain('expected_revision: file.registry.revision');
    expect(detail).toContain('refresh();');
  });
  it("does not hide file verification behind unrelated upload or write permission", () => {
    expect(detail).toContain("const canShowVerification = registryScopes.enabled && metadataEnabled &&");
    expect(detail).toContain("registryScopes.canManage && canVerifyCategory;");
    expect(detail).toContain("fileActionScopes.ndaRead");
    expect(detail).toContain("fileActionScopes.stakeholderRead");
    expect(detail).toContain("fileActionScopes.internalRead");
    expect(detail).toContain('{canShowVerification && file.registry_status === "unverified" && registry ? (');
    expect(detail).not.toContain('{canManage && file.registry_status === "unverified" && registry ? (');
    expect(detail).toContain('disabled={!canVerifyFile || verifyingFile}');
  });
  it("never turns a successful preview or relationship edit into a fake provider verification", () => {
    expect(api).toContain("verifyRegisteredDocumentFile");
    expect(api).toContain('documentUploadIsSameOrigin(request)');
    expect(detail).not.toContain('onPreview={() => verifyFile()}');
  });
});
