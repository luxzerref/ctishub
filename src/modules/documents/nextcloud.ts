import { resolveDocumentFolder, type DocumentFile, type DocumentFolder } from "@/modules/documents/catalog";

/**
 * Server-side, read-only WebDAV adapter.
 * Never accept a raw remote URL/path from a browser request.
 */
const approvedHost = "drive.bssn.go.id";
const approvedRoot = "[ JUSTCTIS-HUB ]";
const responseLimit = 2_000_000;

type Config = { baseUrl: string; username: string; password: string };
export type NextcloudErrorCode = "NOT_CONFIGURED" | "INVALID_CONFIGURATION" | "AUTH_REJECTED" | "FOLDER_NOT_FOUND" | "PROVIDER_ERROR";

export class NextcloudError extends Error {
  constructor(readonly code: NextcloudErrorCode) {
    super(code);
    this.name = "NextcloudError";
  }
}

export function readNextcloudConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const raw = env.NEXTCLOUD_WEBDAV_BASE_URL?.trim() ?? "";
  const username = env.NEXTCLOUD_WEBDAV_USER?.trim() ?? "";
  const password = env.NEXTCLOUD_APP_PASSWORD ?? "";
  if (!raw || !username || !password) throw new NextcloudError("NOT_CONFIGURED");
  let url: URL;
  try { url = new URL(raw); } catch { throw new NextcloudError("INVALID_CONFIGURATION"); }
  if (
    url.protocol !== "https:" || url.hostname !== approvedHost || url.port !== "" ||
    url.username !== "" || url.password !== "" || url.search !== "" || url.hash !== "" ||
    !/^\/remote\.php\/dav\/files\/[a-z0-9_-]+\/?$/i.test(url.pathname) ||
    (env.NEXTCLOUD_ROOT_PATH ?? approvedRoot) !== approvedRoot
  ) throw new NextcloudError("INVALID_CONFIGURATION");
  return { baseUrl: url.href.replace(/\/+$/, ""), username, password };
}

export function getDocumentFolderUrl(config: Pick<Config, "baseUrl">, folder: DocumentFolder): URL {
  const path = [approvedRoot, folder.groupLabel, folder.label].map(encodeURIComponent).join("/");
  return new URL(config.baseUrl + "/" + path + "/");
}

const xmlEntities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
function unescapeXml(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (match, entity: string) => {
    if (!entity.startsWith("#")) return xmlEntities[entity.toLowerCase()] ?? match;
    const codePoint = entity.charAt(1).toLowerCase() === "x"
      ? Number.parseInt(entity.slice(2), 16) : Number.parseInt(entity.slice(1), 10);
    return Number.isInteger(codePoint) && codePoint > 0 && codePoint <= 0x10ffff
      && !(codePoint >= 0xd800 && codePoint <= 0xdfff)
      ? String.fromCodePoint(codePoint) : match;
  });
}

function property(xml: string, name: string): string | null {
  const tag = "(?:[a-zA-Z_][\\w.-]*:)?";
  const re = new RegExp("<" + tag + name + "(?:\\s[^>]*)?>([\\s\\S]*?)<\\/" + tag + name + "\\s*>", "i");
  const result = re.exec(xml);
  return result ? unescapeXml(result[1].trim()) : null;
}

export function parseWebDavListing(xml: string, folderUrl: URL): DocumentFile[] {
  if (xml.length > responseLimit) throw new NextcloudError("PROVIDER_ERROR");
  const prefix = decodeURIComponent(folderUrl.pathname).replace(/\/+$/, "") + "/";
  const files: DocumentFile[] = [];
  const blocks = xml.matchAll(/<(?:[a-zA-Z_][\w.-]*:)?response\b[^>]*>([\s\S]*?)<\/(?:[a-zA-Z_][\w.-]*:)?response\s*>/gi);
  for (const item of blocks) {
    const body = item[1];
    const href = property(body, "href");
    if (!href) continue;
    let url: URL;
    try { url = new URL(href, folderUrl.origin); } catch { continue; }
    if (url.origin !== folderUrl.origin) continue;
    let pathname: string;
    try { pathname = decodeURIComponent(url.pathname).replace(/\/+$/, ""); } catch { continue; }
    if (!pathname.startsWith(prefix)) continue; // skips this folder and any outside path
    const name = pathname.slice(prefix.length);
    if (!name || name === "." || name === ".." || name.includes("/") || name.includes("\\")) continue;
    const resourceType = property(body, "resourcetype") ?? "";
    const kind = /<(?:[a-zA-Z_][\w.-]*:)?collection\b/i.test(resourceType) ? "folder" : "file";
    const rawSize = property(body, "getcontentlength");
    const numericSize = rawSize !== null && /^\d+$/.test(rawSize) ? Number(rawSize) : NaN;
    const rawDate = property(body, "getlastmodified");
    const date = rawDate ? new Date(rawDate) : null;
    files.push({
      name, kind,
      size: Number.isSafeInteger(numericSize) ? numericSize : null,
      modifiedAt: date && !Number.isNaN(date.getTime()) ? date.toISOString() : null,
      mimeType: property(body, "getcontenttype"),
      etag: property(body, "getetag"),
      fileId: property(body, "fileid"),
    });
    if (files.length >= 500) break;
  }
  return files.sort((a, b) => a.kind === b.kind ? a.name.localeCompare(b.name, "id") : a.kind === "folder" ? -1 : 1);
}

const requestBody = '<?xml version="1.0" encoding="utf-8"?>'
  + '<d:propfind xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns">'
  + '<d:prop><d:resourcetype/><d:getcontentlength/><d:getcontenttype/>'
  + '<d:getlastmodified/><d:getetag/><oc:fileid/></d:prop></d:propfind>';

async function boundedResponseBody(response: Response): Promise<string> {
  const length = Number(response.headers.get("content-length"));
  if (Number.isFinite(length) && length > responseLimit) throw new NextcloudError("PROVIDER_ERROR");
  if (!response.body) throw new NextcloudError("PROVIDER_ERROR");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > responseLimit) throw new NextcloudError("PROVIDER_ERROR");
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const output = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { output.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder().decode(output);
}

export async function listDocumentsFromNextcloud(
  folderKey: string,
  env: NodeJS.ProcessEnv = process.env,
  remoteFetch: typeof fetch = fetch,
  timeoutMs = 12000,
): Promise<DocumentFile[]> {
  const folder = resolveDocumentFolder(folderKey);
  if (!folder) throw new NextcloudError("FOLDER_NOT_FOUND");
  const config = readNextcloudConfig(env);
  const remoteUrl = getDocumentFolderUrl(config, folder);
  let response: Response;
  try {
    response = await remoteFetch(remoteUrl, {
      method: "PROPFIND",
      headers: {
        Authorization: "Basic " + Buffer.from(config.username + ":" + config.password, "utf8").toString("base64"),
        Depth: "1",
        "Content-Type": "application/xml; charset=utf-8",
      },
      body: requestBody,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(Math.min(Math.max(timeoutMs, 1000), 30000)),
    });
  } catch { throw new NextcloudError("PROVIDER_ERROR"); }
  if (response.status === 401 || response.status === 403) throw new NextcloudError("AUTH_REJECTED");
  if (response.status === 404) throw new NextcloudError("FOLDER_NOT_FOUND");
  if (response.status !== 207) throw new NextcloudError("PROVIDER_ERROR");
  try { return parseWebDavListing(await boundedResponseBody(response), remoteUrl); }
  catch (error) {
    if (error instanceof NextcloudError) throw error;
    throw new NextcloudError("PROVIDER_ERROR");
  }
}
