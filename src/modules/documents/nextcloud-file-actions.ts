import { randomUUID } from "node:crypto";

import { resolveDocumentFolder, type DocumentFile } from "@/modules/documents/catalog";
import { getDocumentFolderUrl, listDocumentsFromNextcloud, parseWebDavListing, readNextcloudConfig } from "@/modules/documents/nextcloud";

/**
 * File operations always use fixed category paths and the approved BSSN DAV
 * account. Credentials never leave the server. There is no raw-path API.
 */
export const MAX_DOCUMENT_READ_BYTES = 25 * 1024 * 1024;
export const ARCHIVE_FOLDER = "Arsip Terhapus";
export const ARCHIVED_DOCUMENT_FOLDER_KEY = "__archived__";

export type FileActionErrorCode =
  "INVALID_FILE" | "NOT_FOUND" | "STALE_FILE" | "UNSUPPORTED_PREVIEW" |
  "FILE_TOO_LARGE" | "AUTH_REJECTED" | "PROVIDER_ERROR" | "ARCHIVE_FAILED";

export class FileActionError extends Error {
  constructor(readonly status: 400 | 404 | 409 | 413 | 415 | 502, readonly code: FileActionErrorCode) {
    super(code);
    this.name = "FileActionError";
  }
}

export type FileActionTarget = {
  folderKey: string;
  fileName: string;
};

export function resolveFileActionTarget(folderKey: string, fileName: string): {
  folder: NonNullable<ReturnType<typeof resolveDocumentFolder>>;
  filename: string;
  extension: "pdf" | "docx" | "xlsx" | "pptx";
  mime: string;
} {
  const folder = resolveDocumentFolder(folderKey);
  if (!folder) throw new FileActionError(400, "INVALID_FILE");
  const filename = fileName.normalize("NFC");
  if (
    !filename || filename.length > 240 || filename === "." || filename === ".." ||
    filename.startsWith(".") || filename.includes("/") || filename.includes("\\") ||
    /[\u0000-\u001f\u007f%]/u.test(filename)
  ) throw new FileActionError(400, "INVALID_FILE");
  const extension = filename.split(".").at(-1)?.toLowerCase();
  const mimeTypes = {
    pdf: "application/pdf",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  } as const;
  if (!extension || !(extension in mimeTypes)) throw new FileActionError(415, "UNSUPPORTED_PREVIEW");
  const ext = extension as keyof typeof mimeTypes;
  return { folder, filename, extension: ext, mime: mimeTypes[ext] };
}

function authHeader(config: ReturnType<typeof readNextcloudConfig>): string {
  return "Basic " + Buffer.from(config.username + ":" + config.password, "utf8").toString("base64");
}

async function fetchProvider(
  remoteFetch: typeof fetch,
  url: URL,
  init: RequestInit,
): Promise<Response> {
  try {
    return await remoteFetch(url, {
      ...init,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(init.method === "MOVE" ? 60000 : 20000),
    });
  } catch { throw new FileActionError(502, "PROVIDER_ERROR"); }
}

export async function findRemoteDocument(
  folderKey: string,
  fileName: string,
  env: NodeJS.ProcessEnv = process.env,
  remoteFetch: typeof fetch = fetch,
): Promise<{
  file: DocumentFile;
  url: URL;
  auth: string;
  baseUrl: string;
}> {
  const { folder, filename } = resolveFileActionTarget(folderKey, fileName);
  const config = readNextcloudConfig(env);
  const files = await listDocumentsFromNextcloud(folderKey, env, remoteFetch);
  const file = files.find(item => item.kind === "file" && item.name === filename);
  if (!file) throw new FileActionError(404, "NOT_FOUND");
  return {
    file,
    url: new URL(getDocumentFolderUrl(config, folder).href + encodeURIComponent(filename)),
    auth: authHeader(config),
    baseUrl: config.baseUrl,
  };
}

/** Never load an unbounded Nextcloud response into application memory. */
export async function boundedFileBytes(response: Response): Promise<Uint8Array> {
  const declared = response.headers.get("content-length");
  if (declared && Number(declared) > MAX_DOCUMENT_READ_BYTES) {
    await response.body?.cancel().catch(() => {});
    throw new FileActionError(413, "FILE_TOO_LARGE");
  }
  if (!response.body) throw new FileActionError(502, "PROVIDER_ERROR");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let count = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (!value) continue;
      count += value.byteLength;
      if (count > MAX_DOCUMENT_READ_BYTES) {
        await reader.cancel().catch(() => {});
        throw new FileActionError(413, "FILE_TOO_LARGE");
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const content = new Uint8Array(count);
  let cursor = 0;
  for (const chunk of chunks) {
    content.set(chunk, cursor);
    cursor += chunk.byteLength;
  }
  return content;
}

export async function fetchDocumentBytes(
  target: FileActionTarget & { expectedIdentity?: { fileId: string | null; etag: string | null } },
  mode: "preview" | "download",
  env: NodeJS.ProcessEnv = process.env,
  remoteFetch: typeof fetch = fetch,
): Promise<{ bytes: Uint8Array; mime: string; fileName: string; etag: string | null }> {
  const validated = resolveFileActionTarget(target.folderKey, target.fileName);
  if (mode === "preview" && validated.extension !== "pdf") {
    throw new FileActionError(415, "UNSUPPORTED_PREVIEW");
  }
  // One-file DAV metadata request, Depth:0. Do not enumerate the entire
  // category: hundreds of sibling NDA files must never block this PDF.
  const stat = await readRemoteDocumentProperties(
    target.folderKey, target.fileName, env, remoteFetch, { requireIdentity: false },
  );
  if ((target.expectedIdentity?.fileId && stat.fileId !== target.expectedIdentity.fileId) ||
      (target.expectedIdentity?.etag && stat.etag !== target.expectedIdentity.etag)) {
    throw new FileActionError(409, "STALE_FILE");
  }
  if (stat.size !== null && stat.size > MAX_DOCUMENT_READ_BYTES) {
    throw new FileActionError(413, "FILE_TOO_LARGE");
  }
  const config = readNextcloudConfig(env);
  const url = new URL(getDocumentFolderUrl(config, validated.folder).href +
    encodeURIComponent(validated.filename));
  const etag = stat.etag && /^"[^"\r\n]{1,200}"$/.test(stat.etag) ? stat.etag : null;
  const response = await fetchProvider(remoteFetch, url, {
    method: "GET",
    headers: {
      Authorization: authHeader(config),
      ...(etag ? { "If-Match": etag } : {}),
    },
  });
  if (response.status === 401 || response.status === 403) throw new FileActionError(502, "AUTH_REJECTED");
  if (response.status === 404) throw new FileActionError(404, "NOT_FOUND");
  if (response.status === 412) throw new FileActionError(409, "STALE_FILE");
  if (response.status !== 200) throw new FileActionError(502, "PROVIDER_ERROR");
  const bytes = await boundedFileBytes(response);
  if (validated.extension === "pdf" &&
      ![0x25, 0x50, 0x44, 0x46, 0x2d].every((b, i) => bytes[i] === b)) {
    throw new FileActionError(415, "UNSUPPORTED_PREVIEW");
  }
  return { bytes, mime: validated.mime, fileName: validated.filename, etag };
}

async function ensureArchiveFolder(
  config: ReturnType<typeof readNextcloudConfig>,
  remoteFetch: typeof fetch,
): Promise<URL> {
  const archiveUrl = new URL(config.baseUrl + "/" +
    encodeURIComponent("[ JUSTCTIS-HUB ]") + "/" + encodeURIComponent(ARCHIVE_FOLDER) + "/");
  const auth = authHeader(config);
  const create = await fetchProvider(remoteFetch, archiveUrl, {
    method: "MKCOL", headers: { Authorization: auth },
  });
  if (create.status === 201) return archiveUrl;
  if (create.status !== 405) throw new FileActionError(502, "ARCHIVE_FAILED");

  // 405 may indicate an existing file, not a folder: verify resource type.
  const verify = await fetchProvider(remoteFetch, archiveUrl, {
    method: "PROPFIND",
    headers: { Authorization: auth, Depth: "0" },
  });
  if (verify.status !== 207) throw new FileActionError(502, "ARCHIVE_FAILED");
  const xml = await verify.text();
  if (xml.length > 16_384 || !/<(?:[A-Za-z_][\w.-]*:)?collection\s*\/?>/i.test(xml)) {
    throw new FileActionError(502, "ARCHIVE_FAILED");
  }
  return archiveUrl;
}

export function assertUnchangedFile(
  remote: DocumentFile,
  expected: { fileId: string; etag: string },
): void {
  // No destructive/move operation without reliable file-ID and ETag.
  if (!remote.fileId || !remote.etag || !expected.fileId || !expected.etag ||
    remote.fileId !== expected.fileId || remote.etag !== expected.etag) {
    throw new FileActionError(409, "STALE_FILE");
  }
}

export async function moveDocumentIntoArchive(
  target: FileActionTarget & { expectedFileId: string; expectedEtag: string },
  env: NodeJS.ProcessEnv = process.env,
  remoteFetch: typeof fetch = fetch,
): Promise<{ archiveName: string; originalFileId: string }> {
  const verified = resolveFileActionTarget(target.folderKey, target.fileName);
  const remote = await findRemoteDocument(target.folderKey, target.fileName, env, remoteFetch);
  assertUnchangedFile(remote.file, { fileId: target.expectedFileId, etag: target.expectedEtag });
  const config = readNextcloudConfig(env);
  const archiveFolderUrl = await ensureArchiveFolder(config, remoteFetch);
  const archiveName = randomUUID() + "." + verified.extension;
  const destination = new URL(archiveFolderUrl.href + encodeURIComponent(archiveName));
  const result = await fetchProvider(remoteFetch, remote.url, {
    method: "MOVE",
    headers: {
      Authorization: remote.auth,
      Destination: destination.href,
      Overwrite: "F",
      "If-Match": target.expectedEtag,
    },
  });
  if (result.status === 201 || result.status === 204) {
    return { archiveName, originalFileId: target.expectedFileId };
  }
  if (result.status === 412 || result.status === 409) throw new FileActionError(409, "STALE_FILE");
  if (result.status === 404) throw new FileActionError(404, "NOT_FOUND");
  if (result.status === 401 || result.status === 403) throw new FileActionError(502, "AUTH_REJECTED");
  throw new FileActionError(502, "ARCHIVE_FAILED");
}


/**
 * Verify ONE exact Nextcloud DAV file without enumerating its parent folder.
 * The response is metadata-only (Depth: 0), and the browser never sees
 * Nextcloud credentials, remote URLs or raw DAV response bytes.
 */
export async function readRemoteDocumentProperties(
  folderKey: string,
  fileName: string,
  env: NodeJS.ProcessEnv = process.env,
  remoteFetch: typeof fetch = fetch,
  options: { requireIdentity?: boolean } = {},
): Promise<DocumentFile> {
  const { folder, filename } = resolveFileActionTarget(folderKey, fileName);
  const config = readNextcloudConfig(env);
  const folderUrl = getDocumentFolderUrl(config, folder);
  const fileUrl = new URL(folderUrl.href + encodeURIComponent(filename));
  const body = '<?xml version="1.0" encoding="utf-8"?>'
    + '<d:propfind xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns">'
    + '<d:prop><d:resourcetype/><d:getcontentlength/><d:getcontenttype/>'
    + '<d:getlastmodified/><d:getetag/><oc:fileid/></d:prop></d:propfind>';
  const response = await fetchProvider(remoteFetch, fileUrl, {
    method: "PROPFIND",
    headers: {
      Authorization: authHeader(config),
      Depth: "0",
      "Content-Type": "application/xml; charset=utf-8",
    },
    body,
  });
  if (response.status === 401 || response.status === 403) throw new FileActionError(502, "AUTH_REJECTED");
  if (response.status === 404) throw new FileActionError(404, "NOT_FOUND");
  if (response.status !== 207) throw new FileActionError(502, "PROVIDER_ERROR");
  const xml = await boundedDavMetadata(response);
  const files = parseWebDavListing(xml, folderUrl);
  if (files.length !== 1 || files[0].kind !== "file" || files[0].name !== filename ||
      (options.requireIdentity !== false &&
        (!/^\d{1,32}$/.test(files[0].fileId ?? "") ||
         !/^"[^"\r\n]{1,200}"$/.test(files[0].etag ?? "")))) {
    throw new FileActionError(502, "PROVIDER_ERROR");
  }
  return files[0];
}

async function boundedDavMetadata(response: Response): Promise<string> {
  const limit = 65_536;
  const declared = response.headers.get("content-length");
  if (declared && Number(declared) > limit) throw new FileActionError(502, "PROVIDER_ERROR");
  if (!response.body) throw new FileActionError(502, "PROVIDER_ERROR");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      if (!part.value) continue;
      size += part.value.byteLength;
      if (size > limit) {
        await reader.cancel().catch(() => {});
        throw new FileActionError(502, "PROVIDER_ERROR");
      }
      chunks.push(part.value);
    }
  } catch {
    throw new FileActionError(502, "PROVIDER_ERROR");
  } finally { reader.releaseLock(); }
  const result = new Uint8Array(size);
  let index = 0;
  for (const chunk of chunks) { result.set(chunk, index); index += chunk.byteLength; }
  return new TextDecoder().decode(result);
}
