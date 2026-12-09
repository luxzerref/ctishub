import { describe, expect, it } from "vitest";
import { indexProvesMissing, planSameFolderRenames, type RegisteredLocator } from "@/modules/documents/identity-policy";
import type { DocumentFile } from "@/modules/documents/catalog";

const scan = new Date("2026-12-08T01:00:00Z");
const record: RegisteredLocator = {
  id: "doc-1", fileName: "old.pdf", providerFileId: "123", providerEtag: '"same"',
  revision: 2, archivedAt: null, archivePendingAt: null, updatedAt: new Date("2026-12-07T01:00:00Z"),
};
const renamed: DocumentFile = {
  name: "new.pdf", kind: "file", fileId: "123", etag: '"same"',
  size: 100, modifiedAt: null, mimeType: "application/pdf",
};
describe("Document identity reconciliation policy", () => {
  it("plans one exact same-folder rename without changing identity", () => {
    expect(planSameFolderRenames([record], [renamed], scan)).toEqual([{ record, candidate: renamed }]);
  });
  it("refuses changed identities, changed ETag, missing identity and unsafe filenames", () => {
    for (const file of [{ ...renamed, fileId: "456" }, { ...renamed, etag: '"new"' }, { ...renamed, fileId: null }, { ...renamed, name: "../other.pdf" }]) {
      expect(planSameFolderRenames([record], [file], scan)).toEqual([]);
    }
  });
  it("refuses occupied locators and duplicate provider matches", () => {
    expect(planSameFolderRenames([record], [renamed, { ...renamed, name: record.fileName, fileId: "456" }], scan)).toEqual([]);
    expect(planSameFolderRenames([record, { ...record, id: "doc-2", providerFileId: "456", fileName: renamed.name }], [renamed], scan)).toEqual([]);
    expect(planSameFolderRenames([record], [renamed, { ...renamed, name: "another.pdf" }], scan)).toEqual([]);
  });
  it("refuses stale scans, archived records and incomplete inventory", () => {
    for (const other of [{ ...record, archivePendingAt: scan }, { ...record, archivedAt: scan }, { ...record, updatedAt: new Date(scan.getTime() + 1) }]) {
      expect(planSameFolderRenames([other], [renamed], scan)).toEqual([]);
    }
    expect(planSameFolderRenames([record], Array.from({ length: 500 }, (_, i) => ({ ...renamed, name: i + ".pdf" })), scan)).toEqual([]);
  });
  it("requires a successful scan newer than the registry record for missing status", () => {
    const sync = { status: "ok", lastAttemptAt: scan, lastSuccessAt: scan };
    expect(indexProvesMissing(sync, record.updatedAt)).toBe(true);
    expect(indexProvesMissing({ ...sync, status: "error" }, record.updatedAt)).toBe(false);
    expect(indexProvesMissing(sync, new Date(scan.getTime() + 1))).toBe(false);
    expect(indexProvesMissing(null, record.updatedAt)).toBe(false);
  });
});
