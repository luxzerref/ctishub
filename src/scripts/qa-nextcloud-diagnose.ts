/**
 * Read-only QA connectivity probe. Never output credentials, token headers,
 * document names, full account paths, or response bodies.
 */
import { basename } from "node:path";
import nextEnv from "@next/env";

import { resolveDocumentFolder } from "@/modules/documents/catalog";
import { getDocumentFolderUrl, readNextcloudConfig } from "@/modules/documents/nextcloud";

const maxBytes = 2_000_000; // Must match the current WebDAV adapter limit.
const xml = '<?xml version="1.0" encoding="utf-8"?>'
  + '<d:propfind xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns">'
  + '<d:prop><d:resourcetype/><d:getcontentlength/><d:getcontenttype/>'
  + '<d:getlastmodified/><d:getetag/><oc:fileid/></d:prop></d:propfind>';

async function main(): Promise<void> {
  if (process.env.NODE_ENV !== "production" || basename(process.cwd()) !== "ctishub-masterdata-qa") {
    throw new Error("STOP: This probe runs only from the isolated QA directory.");
  }
  nextEnv.loadEnvConfig(process.cwd(), false);

  const folderKey = process.argv[2] || "nda-pks";
  const folder = resolveDocumentFolder(folderKey);
  if (!folder) throw new Error("STOP: Unknown CTIS document folder key.");

  const config = readNextcloudConfig();
  const url = getDocumentFolderUrl(config, folder);
  const start = Date.now();
  console.log("CTIS QA WebDAV diagnostic (PROPFIND, READ ONLY)");
  console.log("Category:", folder.key);
  console.log("Credentials: loaded (values intentionally hidden)");
  console.log("Registry enabled:", process.env.CTIS_DOCUMENT_REGISTRY_ENABLED === "true");

  const response = await fetch(url, {
    method: "PROPFIND",
    headers: {
      Authorization: "Basic " + Buffer.from(config.username + ":" + config.password).toString("base64"),
      Depth: "1",
      "Content-Type": "application/xml; charset=utf-8",
    },
    body: xml,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(12000),
  });
  console.log("WebDAV HTTP status:", response.status);
  console.log("Elapsed ms:", Date.now() - start);
  console.log("Declared response bytes:", response.headers.get("content-length") ?? "unknown");
  if (response.status !== 207) {
    await response.body?.cancel();
    console.log("Result: Upstream response is not 207; inspect provider availability or restrictions.");
    process.exitCode = 1;
    return;
  }
  if (!response.body) throw new Error("WebDAV replied 207 without a response body.");
  const reader = response.body.getReader();
  let bytes = 0;
  let overLimit = false;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        overLimit = true;
        await reader.cancel();
        break;
      }
    }
  } finally { reader.releaseLock(); }
  console.log("Actual response bytes:", bytes);
  console.log("Exceeded 2MB adapter limit:", overLimit ? "YES" : "no");
  console.log("Result:", overLimit ? "Response is larger than the current adapter limit." :
    "WebDAV reachable with 207 and response within size limit.");
  if (overLimit) process.exitCode = 1;
}

main().catch((caught: unknown) => {
  // Log only structured classifications, never URL, secrets, or error.message.
  const errorName = caught instanceof Error ? caught.name : "UnknownError";
  const cause = caught instanceof Error ? (caught as Error & { cause?: unknown }).cause : null;
  const causeCode = typeof cause === "object" && cause && "code" in cause
    ? (cause as { code: unknown }).code : null;
  console.error("Diagnostic failed:", errorName);
  if (typeof causeCode === "string" && /^[A-Z_]{3,32}$/.test(causeCode)) {
    console.error("Transport reason:", causeCode);
  }
  process.exitCode = 1;
});
