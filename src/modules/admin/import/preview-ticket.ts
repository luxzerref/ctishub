import { createHash, createHmac, timingSafeEqual } from "node:crypto";

import { type ImportKind, SpreadsheetImportError } from "@/modules/admin/import/spreadsheet";

type PreviewKind = ImportKind | "calendar-ics";

type TicketPayload = {
  v: 1;
  kind: PreviewKind;
  actor: string;
  sha256: string;
  at: number;
};

const expirationSeconds = 20 * 60;

function getSigningSecret(): string {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret || secret.length < 16) {
    throw new SpreadsheetImportError(503, "PREVIEW_SIGNING_UNAVAILABLE");
  }
  return secret;
}

function digest(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function signature(raw: string): Buffer {
  return createHmac("sha256", getSigningSecret()).update(raw).digest();
}

export function createImportPreviewTicket(kind: PreviewKind, actor: string, bytes: Buffer): string {
  const payload: TicketPayload = {
    v: 1, kind, actor, sha256: digest(bytes), at: Math.floor(Date.now() / 1000),
  };
  const raw = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return raw + "." + signature(raw).toString("base64url");
}

export function assertImportPreviewTicket(
  ticket: string,
  kind: PreviewKind,
  actor: string,
  bytes: Buffer,
): void {
  if (!ticket || ticket.length > 2048 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(ticket)) {
    throw new SpreadsheetImportError(409, "PREVIEW_REQUIRED");
  }
  const [raw, received] = ticket.split(".");
  const expected = signature(raw);
  let supplied: Buffer;
  try {
    supplied = Buffer.from(received, "base64url");
  } catch {
    throw new SpreadsheetImportError(409, "INVALID_PREVIEW_TOKEN");
  }
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    throw new SpreadsheetImportError(409, "INVALID_PREVIEW_TOKEN");
  }
  let payload: TicketPayload;
  try {
    payload = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as TicketPayload;
  } catch {
    throw new SpreadsheetImportError(409, "INVALID_PREVIEW_TOKEN");
  }
  const seconds = Math.floor(Date.now() / 1000);
  if (
    payload.v !== 1 || payload.kind !== kind || payload.actor !== actor ||
    payload.sha256 !== digest(bytes) || !Number.isSafeInteger(payload.at) ||
    payload.at > seconds + 30 || seconds - payload.at > expirationSeconds
  ) {
    throw new SpreadsheetImportError(409, "PREVIEW_EXPIRED_OR_CHANGED");
  }
}
