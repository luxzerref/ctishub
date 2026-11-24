import { describe, expect, it, vi } from "vitest";

import { readRemoteDocumentProperties, FileActionError } from "@/modules/documents/nextcloud-file-actions";

const env = {
  NODE_ENV: "test",
  NEXTCLOUD_WEBDAV_BASE_URL: "https://drive.bssn.go.id/remote.php/dav/files/QA_TEST_ACCOUNT",
  NEXTCLOUD_WEBDAV_USER: "qa.test",
  NEXTCLOUD_APP_PASSWORD: "not-a-real-password",
  NEXTCLOUD_ROOT_PATH: "[ JUSTCTIS-HUB ]",
} as NodeJS.ProcessEnv;

describe("Single-file WebDAV Depth:0 identity inspection", () => {
  it("requests only file properties and parses unchanged ETag/File ID", async () => {
    const mock = vi.fn().mockImplementation(async (resource: URL, init: RequestInit) => {
      const href = new URL(String(resource)).pathname;
      const xml = [
        '<d:multistatus xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns">',
        '<d:response><d:href>' + href + '</d:href>',
        '<d:propstat><d:prop><d:resourcetype/>',
        '<d:getcontentlength>1024</d:getcontentlength>',
        '<d:getcontenttype>application/pdf</d:getcontenttype>',
        '<d:getetag>"etag-one"</d:getetag><oc:fileid>12345</oc:fileid>',
        '</d:prop></d:propstat></d:response></d:multistatus>',
      ].join("");
      expect(init.method).toBe("PROPFIND");
      expect((init.headers as Record<string, string>).Depth).toBe("0");
      expect(String(resource)).toContain("NDA-Kementan.pdf");
      expect(String(resource)).toContain("drive.bssn.go.id");
      return new Response(xml, { status: 207, headers: { "content-type": "application/xml" } });
    });
    const file = await readRemoteDocumentProperties("nda-pks", "NDA-Kementan.pdf",
      env, mock as unknown as typeof fetch);
    expect(file).toMatchObject({
      name: "NDA-Kementan.pdf", kind: "file", fileId: "12345",
      etag: '"etag-one"', size: 1024,
    });
    expect(mock).toHaveBeenCalledTimes(1);
  });
  it("rejects invalid names before any remote request", async () => {
    const mock = vi.fn();
    await expect(readRemoteDocumentProperties("nda-pks", "../outside.pdf",
      env, mock as unknown as typeof fetch)).rejects.toBeInstanceOf(FileActionError);
    expect(mock).not.toHaveBeenCalled();
  });
  it("rejects missing file or incomplete metadata (never assumes verification)", async () => {
    const missing = vi.fn().mockResolvedValue(new Response("", { status: 404 }));
    await expect(readRemoteDocumentProperties("nda-pks", "NDA-Kementan.pdf",
      env, missing as unknown as typeof fetch)).rejects.toMatchObject({ code: "NOT_FOUND" });
    const response = vi.fn().mockImplementation(async (resource: URL) => new Response(
      '<d:multistatus xmlns:d="DAV:"><d:response><d:href>' +
        new URL(String(resource)).pathname +
        '</d:href><d:propstat><d:prop><d:getetag>"abc"</d:getetag></d:prop>' +
        '</d:propstat></d:response></d:multistatus>',
      { status: 207 },
    ));
    await expect(readRemoteDocumentProperties("nda-pks", "NDA-Kementan.pdf",
      env, response as unknown as typeof fetch)).rejects.toMatchObject({ code: "PROVIDER_ERROR" });
  });
});
