import { describe, expect, it, vi } from "vitest";

import { documentGroups, resolveDocumentFolder } from "@/modules/documents/catalog";
import {
  getDocumentFolderUrl, listDocumentsFromNextcloud, NextcloudError,
  parseWebDavListing, readNextcloudConfig,
} from "@/modules/documents/nextcloud";

const settings: NodeJS.ProcessEnv = {
  NODE_ENV: "test",
  NEXTCLOUD_WEBDAV_BASE_URL: "https://drive.bssn.go.id/remote.php/dav/files/ACCOUNT",
  NEXTCLOUD_WEBDAV_USER: "qa-user",
  NEXTCLOUD_APP_PASSWORD: "dummy-secret-not-real",
  NEXTCLOUD_ROOT_PATH: "[ JUSTCTIS-HUB ]",
};

const folder = resolveDocumentFolder("nda-pks")!;
const url = getDocumentFolderUrl(readNextcloudConfig(settings), folder);
const relativePath = "/remote.php/dav/files/ACCOUNT/%5B%20JUSTCTIS-HUB%20%5D/Dokumen%20Stakeholder/NDA%20-%20Perjanjian%20Kerja%20Sama/";
const exampleXml = '<d:multistatus xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns">'
  + '<d:response><d:href>' + relativePath + '</d:href></d:response>'
  + '<d:response><d:href>' + relativePath + 'NDA_A%20%26%20B.pdf</d:href>'
  + '<d:propstat><d:prop><d:resourcetype/><d:getcontentlength>4096</d:getcontentlength>'
  + '<d:getcontenttype>application/pdf</d:getcontenttype>'
  + '<d:getlastmodified>Mon, 23 Nov 2026 04:00:00 GMT</d:getlastmodified>'
  + '<d:getetag>&quot;etag1&quot;</d:getetag><oc:fileid>123</oc:fileid>'
  + '</d:prop></d:propstat></d:response></d:multistatus>';

describe("Nextcloud document catalogue and WebDAV adapter", () => {
  it("maps exactly 12 approved categories without arbitrary traversal", () => {
    expect(documentGroups.flatMap(g => g.folders)).toHaveLength(12);
    expect(resolveDocumentFolder("sop")?.groupLabel).toBe("Dokumen Internal");
    expect(resolveDocumentFolder("../SOP")).toBeNull();
  });
  it("keeps approved folder name and account URL strictly scoped", () => {
    expect(url.href).toContain("%5B%20JUSTCTIS-HUB%20%5D");
    expect(url.href).not.toContain("dummy-secret-not-real");
    for (const unsafe of [
      "https://evil.example/remote.php/dav/files/ACCOUNT",
      "http://drive.bssn.go.id/remote.php/dav/files/ACCOUNT",
      "https://drive.bssn.go.id/remote.php/dav/files/ACCOUNT/extra",
      "https://drive.bssn.go.id/remote.php/dav/files/ACCOUNT?x=1",
    ]) expect(() => readNextcloudConfig({ ...settings, NEXTCLOUD_WEBDAV_BASE_URL: unsafe }))
      .toThrow(NextcloudError);
  });
  it("reads file metadata and excludes parent/different directory", () => {
    const files = parseWebDavListing(exampleXml, url);
    expect(files).toEqual([{
      name: "NDA_A & B.pdf", kind: "file", size: 4096,
      modifiedAt: "2026-11-23T04:00:00.000Z",
      mimeType: "application/pdf", etag: '"etag1"', fileId: "123",
    }]);
    const outside = exampleXml.replace("</d:multistatus>",
      '<d:response><d:href>/remote.php/dav/files/ACCOUNT/private.pdf</d:href></d:response></d:multistatus>');
    expect(parseWebDavListing(outside, url)).toHaveLength(1);
  });
  it("issues read-only PROPFIND with private authorization header", async () => {
    const provider = vi.fn().mockResolvedValue(new Response(exampleXml, { status: 207 }));
    expect(await listDocumentsFromNextcloud("nda-pks", settings, provider as typeof fetch)).toHaveLength(1);
    const [target, options] = provider.mock.calls[0] as [URL, RequestInit];
    expect(target.href).not.toContain(settings.NEXTCLOUD_APP_PASSWORD!);
    expect(options.method).toBe("PROPFIND");
    expect(options.redirect).toBe("error");
    expect((options.headers as Record<string, string>).Authorization).toMatch(/^Basic /);
  });
  it("returns safe provider errors when authentication fails", async () => {
    const provider = vi.fn().mockResolvedValue(new Response("", { status: 401 }));
    await expect(listDocumentsFromNextcloud("nda-pks", settings, provider as typeof fetch))
      .rejects.toMatchObject({ code: "AUTH_REJECTED" });
  });
});
