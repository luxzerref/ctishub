import { describe, expect, it } from "vitest";

import { makeDocumentArchiveRequest } from "@/modules/documents/archive-request";

const unregistered = {
  name: "CTIS dummy.pdf",
  fileId: "12345",
  etag: '"etag-123"',
};

describe("Document archive client request", () => {
  it("sends explicit null revision for an unregistered Nextcloud file", () => {
    const payload = makeDocumentArchiveRequest("sop", unregistered, "HAPUS");
    const transmitted = JSON.parse(JSON.stringify(payload));
    expect(transmitted).toEqual({
      folder_key: "sop",
      file_name: "CTIS dummy.pdf",
      file_id: "12345",
      etag: '"etag-123"',
      expected_revision: null,
      confirm: "HAPUS",
    });
    expect(Object.hasOwn(transmitted, "expected_revision")).toBe(true);
  });

  it("preserves metadata revision for an already registered document", () => {
    const transmitted = JSON.parse(JSON.stringify(makeDocumentArchiveRequest(
      "nda-pks",
      { ...unregistered, registry: { revision: 4 } },
      "HAPUS",
    )));
    expect(transmitted.expected_revision).toBe(4);
  });

  it("treats a null registry as a required explicit null revision", () => {
    const transmitted = JSON.parse(JSON.stringify(makeDocumentArchiveRequest(
      "sop", { ...unregistered, registry: null }, "HAPUS",
    )));
    expect(transmitted).toHaveProperty("expected_revision", null);
  });
});
