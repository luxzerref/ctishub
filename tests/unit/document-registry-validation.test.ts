import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { parseRegistryInput, readRegistryJson } from "@/modules/documents/registry-validation";
import {
  decorateNextcloudListing, providerIdentityChanged,
} from "@/modules/documents/registry";
import type { DocumentFile } from "@/modules/documents/catalog";

const valid = {
  folder_key: "nda-pks",
  file_name: "NDA-Uji.pdf",
  title: "NDA Uji",
  reference_number: null,
  document_date: "2026-11-23",
  classification: null,
  notes: "Data dummy",
  stakeholder_ids: ["stakeholder-1", "stakeholder-1"],
  activity_ids: ["activity-1"],
  expected_revision: null,
};
const file: DocumentFile = {
  name: "NDA-Uji.pdf", kind: "file", fileId: "123", etag: '"etag"',
  size: 123, mimeType: "application/pdf", modifiedAt: "2026-11-23T00:00:00Z",
};

const record = {
  id: "doc-1", folderKey: "nda-pks", fileName: file.name,
  providerFileId: file.fileId, providerEtag: file.etag,
  title: "NDA Uji", referenceNumber: "DUMMY", documentDate: null,
  classification: null, notes: "Dummy only", revision: 1,
  stakeholders: [], activities: [],
};

describe("Nextcloud document metadata validation", () => {
  it("accepts valid links and deduplicates ids without guessing owner", () => {
    expect(parseRegistryInput(valid)).toMatchObject({
      fileName: "NDA-Uji.pdf", folderKey: "nda-pks",
      stakeholderIds: ["stakeholder-1"], activityIds: ["activity-1"],
      expectedRevision: null,
    });
  });
  it("preserves the expected registered identity on metadata edits", () => {
    expect(parseRegistryInput({ ...valid, expected_revision: 2, document_id: "doc-1" })).toMatchObject({ expectedRevision: 2, expectedDocumentId: "doc-1" });
    expect(() => parseRegistryInput({ ...valid, document_id: "../other" })).toThrow();
  });
  it("rejects unsupported folders, traversal and invalid reference IDs", () => {
    for (const input of [
      { ...valid, folder_key: "../sop" },
      { ...valid, file_name: "../private.pdf" },
      { ...valid, stakeholder_ids: ["../../user"] },
      { ...valid, activity_ids: ["<code>"] },
      { ...valid, other_field: "unexpected" },
      { ...valid, expected_revision: 0 },
      { ...valid, document_date: "2026-02-30" },
    ]) {
      expect(() => parseRegistryInput(input)).toThrow();
    }
  });
  it("bounds JSON metadata before parsing", async () => {
    const make = (body: string) => new Request("http://localhost/registry", {
      method: "POST", body,
      headers: { "Content-Type": "application/json" },
    });
    expect(await readRegistryJson(make(JSON.stringify(valid)))).toMatchObject(valid);
    await expect(readRegistryJson(make("x".repeat(17000)))).rejects.toMatchObject({
      code: "INVALID_INPUT",
    });
  });
  it("displays remote files without auto-linking and preserves missing rows", () => {
    expect(decorateNextcloudListing([file], [])[0].registry_status).toBe("unregistered");
    expect(decorateNextcloudListing([file], [record] as never[])[0].registry_status).toBe("unlinked");
    expect(decorateNextcloudListing([], [record] as never[])[0].registry_status).toBe("missing");
    expect(decorateNextcloudListing([], [record] as never[], { complete: false })[0].registry_status)
      .toBe("unverified");
    expect(decorateNextcloudListing([file], [
      { ...record, stakeholders: [{ stakeholder: { id: "x", name: "Org", code: "ABC" } }] },
    ] as never[])[0].registry_status).toBe("linked");
  });
  it("flags changed file identity without rewriting saved metadata", () => {
    expect(providerIdentityChanged(file, record)).toBe(false);
    expect(providerIdentityChanged({ ...file, etag: "changed" }, record)).toBe(true);
    expect(providerIdentityChanged({ ...file, fileId: "456" }, record)).toBe(true);
    expect(decorateNextcloudListing([{ ...file, fileId: "456" }], [record] as never[])[0]
      .registry_status).toBe("changed");
  });
});
