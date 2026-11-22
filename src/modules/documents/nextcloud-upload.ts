import { resolveDocumentFolder } from "@/modules/documents/catalog";
import { getDocumentFolderUrl, readNextcloudConfig } from "@/modules/documents/nextcloud";
import { validateDocumentBytes, validateDocumentFileName } from "@/modules/documents/upload-validation";

export type UploadProviderErrorCode =
  "FILE_EXISTS" | "AUTH_REJECTED" | "FOLDER_NOT_FOUND" |
  "STORAGE_FULL" | "FILE_TOO_LARGE" | "PROVIDER_ERROR";

export class UploadProviderError extends Error {
  constructor(readonly code: UploadProviderErrorCode) {
    super(code);
    this.name = "UploadProviderError";
  }
}

/**
 * Creates one new Nextcloud file, never an overwrite.
 * The URL is constructed exclusively from the fixed CTIS category catalogue.
 */
export async function uploadDocumentToNextcloud(
  folderKey: string,
  fileName: string,
  bytes: Uint8Array,
  env: NodeJS.ProcessEnv = process.env,
  remoteFetch: typeof fetch = fetch,
): Promise<{ filename: string; size: number }> {
  const folder = resolveDocumentFolder(folderKey);
  if (!folder) throw new UploadProviderError("FOLDER_NOT_FOUND");
  const file = validateDocumentFileName(fileName);
  validateDocumentBytes(bytes, file.extension);
  const config = readNextcloudConfig(env);
  const folderUrl = getDocumentFolderUrl(config, folder);
  const url = new URL(folderUrl.href + encodeURIComponent(file.filename));
  const authHeader = "Basic " + Buffer.from(
    config.username + ":" + config.password, "utf8",
  ).toString("base64");
  const common = { Authorization: authHeader };

  let existing: Response;
  try {
    existing = await remoteFetch(url, {
      method: "HEAD", headers: common, cache: "no-store",
      redirect: "error", signal: AbortSignal.timeout(12000),
    });
  } catch { throw new UploadProviderError("PROVIDER_ERROR"); }

  if (existing.status === 200 || existing.status === 204) throw new UploadProviderError("FILE_EXISTS");
  if (existing.status === 401 || existing.status === 403) throw new UploadProviderError("AUTH_REJECTED");
  if (existing.status !== 404) throw new UploadProviderError("PROVIDER_ERROR");

  let response: Response;
  try {
    response = await remoteFetch(url, {
      method: "PUT",
      headers: {
        ...common,
        "Content-Type": file.mimeType,
        "If-None-Match": "*",
      },
      // Blob is a standard Fetch BodyInit and is bounded to <=20 MiB.
      body: new Blob([Uint8Array.from(bytes)], { type: file.mimeType }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(60000),
    });
  } catch { throw new UploadProviderError("PROVIDER_ERROR"); }

  if (response.status === 201) return { filename: file.filename, size: bytes.byteLength };
  if ([409, 412].includes(response.status)) throw new UploadProviderError("FILE_EXISTS");
  if ([401, 403].includes(response.status)) throw new UploadProviderError("AUTH_REJECTED");
  if (response.status === 404) throw new UploadProviderError("FOLDER_NOT_FOUND");
  if (response.status === 413) throw new UploadProviderError("FILE_TOO_LARGE");
  if (response.status === 507) throw new UploadProviderError("STORAGE_FULL");
  throw new UploadProviderError("PROVIDER_ERROR");
}
