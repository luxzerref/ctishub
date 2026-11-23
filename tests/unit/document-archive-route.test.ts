import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/documents/file-actions-authorization", () => ({ authorizeDocumentAction: vi.fn() }));
vi.mock("@/modules/documents/nextcloud-file-actions", () => ({
  resolveFileActionTarget: vi.fn(),
  findRemoteDocument: vi.fn(),
  assertUnchangedFile: vi.fn(),
  moveDocumentIntoArchive: vi.fn(),
  FileActionError: class FileActionError extends Error {
    constructor(readonly status: number, readonly code: string) { super(code); }
  },
}));
vi.mock("@/modules/documents/document-archive", () => ({
  reserveDocumentArchive: vi.fn(),
  cancelDocumentArchive: vi.fn(),
  completeDocumentArchive: vi.fn(),
  ArchiveConflictError: class ArchiveConflictError extends Error {
    constructor(readonly code: string) { super(code); }
  },
}));

import { POST } from "@/app/api/v1/documents/nextcloud/archive/route";
import { authorizeDocumentAction } from "@/modules/documents/file-actions-authorization";
import {
  findRemoteDocument, assertUnchangedFile, moveDocumentIntoArchive,
} from "@/modules/documents/nextcloud-file-actions";
import {
  ArchiveConflictError, reserveDocumentArchive, cancelDocumentArchive, completeDocumentArchive,
} from "@/modules/documents/document-archive";

const endpoint = "http://localhost:3002/api/v1/documents/nextcloud/archive";
const data = {
  folder_key: "sop", file_name: "SOP Dummy.pdf",
  file_id: "123", etag: '"v1"', expected_revision: 1, confirm: "HAPUS",
};
const reservation = {
  id: "doc-1", reservedRevision: 2,
  originalFolderKey: "sop", originalFileName: "SOP Dummy.pdf",
};
function post(origin = "http://localhost:3002", body: unknown = data) {
  return new Request(endpoint, {
    method: "POST",
    headers: {
      Origin: origin, "Sec-Fetch-Site": "same-origin",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

describe("Archiving via JUSTCTIS (never WebDAV DELETE)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("CTIS_DOCUMENT_REGISTRY_ENABLED", "true");
    vi.stubEnv("CTIS_NEXTCLOUD_ARCHIVE_ENABLED", "true");
    vi.mocked(authorizeDocumentAction).mockResolvedValue({ ok: true, actorId: "qa" });
    vi.mocked(findRemoteDocument).mockResolvedValue({
      file: { name: data.file_name, kind: "file", fileId: "123", etag: '"v1"',
        size: 10, modifiedAt: null, mimeType: "application/pdf" },
      url: new URL("https://drive.bssn.go.id/test"),
      auth: "Basic fake", baseUrl: "https://drive.bssn.go.id",
    });
    vi.mocked(reserveDocumentArchive).mockResolvedValue(reservation);
    vi.mocked(moveDocumentIntoArchive).mockResolvedValue({ archiveName: "uuid.pdf", originalFileId: "123" });
    vi.mocked(completeDocumentArchive).mockResolvedValue(undefined);
    vi.mocked(cancelDocumentArchive).mockResolvedValue(undefined);
  });
  afterEach(() => vi.unstubAllEnvs());

  it("is opt-in and refuses cross-origin requests", async () => {
    vi.stubEnv("CTIS_NEXTCLOUD_ARCHIVE_ENABLED", "false");
    expect((await POST(post())).status).toBe(503);
    vi.stubEnv("CTIS_NEXTCLOUD_ARCHIVE_ENABLED", "true");
    expect((await POST(post("https://evil.example"))).status).toBe(403);
    expect(reserveDocumentArchive).not.toHaveBeenCalled();
  });
  it("requires exact typed confirmation and live permissions", async () => {
    expect((await POST(post(undefined, { ...data, confirm: "DELETE" }))).status).toBe(400);
    vi.mocked(authorizeDocumentAction).mockResolvedValue({ ok: false, status: 403, message: "Denied" });
    expect((await POST(post())).status).toBe(403);
    expect(moveDocumentIntoArchive).not.toHaveBeenCalled();
  });
  it("archives a registered unlinked file and completes DB state", async () => {
    const response = await POST(post());
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ data: { archived: true, recoveryFolder: "Arsip Terhapus" } });
    expect(assertUnchangedFile).toHaveBeenCalled();
    expect(reserveDocumentArchive).toHaveBeenCalledWith({
      folderKey: "sop", fileName: "SOP Dummy.pdf", fileId: "123", etag: '"v1"', revision: 1,
      sizeBytes: 10, mimeType: "application/pdf",
    }, "qa");
    expect(completeDocumentArchive).toHaveBeenCalledWith(reservation, "uuid.pdf", "qa");
  });
  it("accepts null revision for an unregistered file and reserves before moving", async () => {
    const response = await POST(post(undefined, { ...data, expected_revision: null }));
    expect(response.status).toBe(200);
    expect(reserveDocumentArchive).toHaveBeenCalledWith(expect.objectContaining({
      folderKey: "sop", fileName: "SOP Dummy.pdf", revision: null,
      fileId: "123", etag: '"v1"',
    }), "qa");
    expect(moveDocumentIntoArchive).toHaveBeenCalledTimes(1);
    expect(completeDocumentArchive).toHaveBeenCalledTimes(1);
  });
  it("rejects omitted revision even when file ID is present", async () => {
    const { expected_revision: _ignored, ...noRevision } = data;
    const response = await POST(post(undefined, noRevision));
    expect(response.status).toBe(400);
    expect(reserveDocumentArchive).not.toHaveBeenCalled();
  });
  it("refuses a linked document before moving it", async () => {
    vi.mocked(reserveDocumentArchive).mockRejectedValue(new ArchiveConflictError("DOCUMENT_LINKED"));
    const response = await POST(post());
    expect(response.status).toBe(409);
    expect(moveDocumentIntoArchive).not.toHaveBeenCalled();
  });
  it("cancels a metadata reservation if WebDAV MOVE fails", async () => {
    const { FileActionError } = await import("@/modules/documents/nextcloud-file-actions");
    vi.mocked(moveDocumentIntoArchive).mockRejectedValue(new FileActionError(409, "STALE_FILE"));
    const response = await POST(post());
    expect(response.status).toBe(409);
    expect(cancelDocumentArchive).toHaveBeenCalledWith(reservation, "qa", "STALE_FILE");
  });
  it("never retries MOVE if DB completion fails after successful remote archival", async () => {
    vi.mocked(completeDocumentArchive).mockRejectedValue(new Error("DB unavailable"));
    const response = await POST(post());
    expect(response.status).toBe(200);
    expect((await response.json()).warning).toContain("database");
    expect(moveDocumentIntoArchive).toHaveBeenCalledTimes(1);
    expect(cancelDocumentArchive).not.toHaveBeenCalled();
  });
});
