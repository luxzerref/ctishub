import { describe, expect, it, vi } from "vitest";

import {
  assertUnchangedFile, boundedFileBytes, fetchDocumentBytes,
  moveDocumentIntoArchive, resolveFileActionTarget,
  MAX_DOCUMENT_READ_BYTES,
} from "@/modules/documents/nextcloud-file-actions";
import { getDocumentFolderUrl, readNextcloudConfig } from "@/modules/documents/nextcloud";
import { resolveDocumentFolder } from "@/modules/documents/catalog";

const env: NodeJS.ProcessEnv = {
  NODE_ENV: "test",
  NEXTCLOUD_WEBDAV_BASE_URL: "https://drive.bssn.go.id/remote.php/dav/files/ACCOUNT",
  NEXTCLOUD_WEBDAV_USER: "testuser",
  NEXTCLOUD_APP_PASSWORD: "dummy-only",
  NEXTCLOUD_ROOT_PATH: "[ JUSTCTIS-HUB ]",
};
const target = { folderKey: "sop", fileName: "SOP Dummy.pdf" };
const folderUrl = getDocumentFolderUrl(readNextcloudConfig(env), resolveDocumentFolder("sop")!);
const pdf = new TextEncoder().encode("%PDF-1.7\nSynthetic test file only\n");
function webdavXml() {
  return '<d:multistatus xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns">'
    + '<d:response><d:href>' + folderUrl.pathname + '</d:href><d:propstat><d:prop>'
    + '<d:resourcetype><d:collection/></d:resourcetype></d:prop></d:propstat></d:response>'
    + '<d:response><d:href>' + folderUrl.pathname + 'SOP%20Dummy.pdf</d:href>'
    + '<d:propstat><d:prop><d:resourcetype/><d:getcontentlength>' + pdf.byteLength
    + '</d:getcontentlength><d:getcontenttype>application/pdf</d:getcontenttype>'
    + '<d:getetag>&quot;etag1&quot;</d:getetag><oc:fileid>123</oc:fileid>'
    + '</d:prop></d:propstat></d:response></d:multistatus>';
}
function provider() {
  return vi.fn(async (_url: URL, options: RequestInit) => {
    if (options.method === "PROPFIND") return new Response(webdavXml(), { status: 207 });
    if (options.method === "GET") return new Response(new Blob([Uint8Array.from(pdf)]), { status: 200 });
    if (options.method === "MKCOL") return new Response(null, { status: 201 });
    if (options.method === "MOVE") return new Response(null, { status: 201 });
    throw new Error("Unexpected request: " + options.method);
  });
}
describe("Nextcloud PDF / archive adapter", () => {
  it("accepts fixed, encoded folder paths and rejects traversal", () => {
    expect(resolveFileActionTarget("sop", "SOP Dummy.pdf").mime).toBe("application/pdf");
    for (const name of ["../../escape.pdf", "..\\escape.pdf", ".hidden.pdf", "bad\nfile.pdf", "100%25-encoded.pdf"]) {
      expect(() => resolveFileActionTarget("sop", name)).toThrow();
    }
    expect(() => resolveFileActionTarget("sop/..", "x.pdf")).toThrow();
    expect(() => resolveFileActionTarget("sop", "x.exe")).toThrow();
  });

  it("streams authenticated PDF through bounded internal response, never remote URL", async () => {
    const mock = provider();
    const result = await fetchDocumentBytes(target, "preview", env, mock as typeof fetch);
    expect(new TextDecoder().decode(result.bytes)).toContain("Synthetic");
    expect(result.mime).toBe("application/pdf");
    const get = mock.mock.calls.find((call: [URL, RequestInit]) => call[1].method === "GET");
    expect(get?.[0].href).toContain("%5B%20JUSTCTIS-HUB%20%5D");
    const getHeaders = new Headers(get?.[1].headers);
    expect(getHeaders.get("If-Match")).toBe('"etag1"');
    const propfinds = mock.mock.calls.filter((call: [URL, RequestInit]) =>
      call[1].method === "PROPFIND");
    expect(propfinds).toHaveLength(1);
    // Preview/download must inspect the exact file with Depth 0 rather than
    // listing every sibling in the NDA directory.
    expect(propfinds[0][0].pathname).toContain("SOP%20Dummy.pdf");
    expect(new Headers(propfinds[0][1].headers).get("Depth")).toBe("0");
    expect(get?.[0].href).not.toContain("dummy-only");
  });

  it("previews a single-file response without a provider File ID (verification stays stricter)", async () => {
    const mock = vi.fn(async (url: URL, opts: RequestInit) => {
      if (opts.method === "PROPFIND") {
        return new Response(
          '<d:multistatus xmlns:d="DAV:"><d:response><d:href>' +
          url.pathname + '</d:href><d:propstat><d:prop>' +
          '<d:resourcetype/><d:getcontentlength>' + pdf.byteLength +
          '</d:getcontentlength><d:getetag>&quot;etag1&quot;</d:getetag>' +
          '</d:prop></d:propstat></d:response></d:multistatus>',
          { status: 207 },
        );
      }
      if (opts.method === "GET") return new Response(new Blob([Uint8Array.from(pdf)]), { status: 200 });
      throw new Error("Unexpected");
    });
    const result = await fetchDocumentBytes(target, "preview", env, mock as typeof fetch);
    expect(new TextDecoder().decode(result.bytes)).toContain("%PDF-1.7");
    expect(mock.mock.calls).toHaveLength(2);
  });

  it("does not read file bytes if the registered ID or ETag differs", async () => {
    for (const expectedIdentity of [{ fileId: "999", etag: '"etag1"' }, { fileId: "123", etag: '"old"' }]) {
      const mock = provider();
      await expect(fetchDocumentBytes({ ...target, expectedIdentity }, "preview", env, mock as typeof fetch))
        .rejects.toMatchObject({ code: "STALE_FILE" });
      expect(mock.mock.calls.some(call => call[1].method === "GET")).toBe(false);
    }
  });
  it("limits bytes and forbids Office inline previews", async () => {
    expect(MAX_DOCUMENT_READ_BYTES).toBe(25 * 1024 * 1024);
    await expect(boundedFileBytes(new Response("hi", {
      headers: { "Content-Length": String(MAX_DOCUMENT_READ_BYTES + 1) },
    }))).rejects.toMatchObject({ code: "FILE_TOO_LARGE" });
    await expect(fetchDocumentBytes({ folderKey: "sop", fileName: "note.docx" },
      "preview", env, provider() as typeof fetch)).rejects.toMatchObject({
      code: "UNSUPPORTED_PREVIEW",
    });
  });

  it("refuses stale IDs/ETags before moving a file", async () => {
    const remote = { fileId: "123", etag: '"etag1"' };
    expect(() => assertUnchangedFile(remote as never, remote)).not.toThrow();
    expect(() => assertUnchangedFile(remote as never, {
      fileId: "456", etag: '"etag1"',
    })).toThrow();
  });

  it("moves into recoverable archive with non-overwrite and conditional ETag", async () => {
    const mock = provider();
    const result = await moveDocumentIntoArchive({
      ...target, expectedFileId: "123", expectedEtag: '"etag1"',
    }, env, mock as typeof fetch);
    expect(result.originalFileId).toBe("123");
    expect(result.archiveName.endsWith(".pdf")).toBe(true);
    const request = mock.mock.calls.find((call: [URL, RequestInit]) => call[1].method === "MOVE");
    expect(request).toBeDefined();
    const moveHeaders = new Headers(request?.[1].headers);
    expect(moveHeaders.get("Overwrite")).toBe("F");
    expect(moveHeaders.get("If-Match")).toBe('"etag1"');
    expect(moveHeaders.get("Destination")).toContain("Arsip%20Terhapus");
    expect(moveHeaders.get("Destination")).not.toContain("dummy-only");
    expect(mock.mock.calls.some((call: [URL, RequestInit]) => call[1].method === "DELETE")).toBe(false);
  });

  it("never moves a file when the remote listing changed", async () => {
    const mock = provider();
    await expect(moveDocumentIntoArchive({
      ...target, expectedFileId: "123", expectedEtag: '"old"',
    }, env, mock as typeof fetch)).rejects.toMatchObject({ code: "STALE_FILE" });
    expect(mock.mock.calls.some((call: [URL, RequestInit]) => call[1].method === "MOVE")).toBe(false);
  });

  it("fails closed on remote failed MOVE and never deletes", async () => {
    const mock = provider();
    mock.mockImplementation(async (_url: URL, options: RequestInit) => {
      if (options.method === "PROPFIND") return new Response(webdavXml(), { status: 207 });
      if (options.method === "MKCOL") return new Response(null, { status: 201 });
      if (options.method === "MOVE") return new Response(null, { status: 412 });
      throw new Error("unexpected");
    });
    await expect(moveDocumentIntoArchive({
      ...target, expectedFileId: "123", expectedEtag: '"etag1"',
    }, env, mock as typeof fetch)).rejects.toMatchObject({ code: "STALE_FILE" });
  });
});
