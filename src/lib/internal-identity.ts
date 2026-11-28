import { randomUUID } from "node:crypto";

/** One opaque ID, mirrored into the required legacy code column only during
 * the backwards-compatible transition. No separate sequence or code. */
export function newInternalIdentity(): string {
  return "ID_" + randomUUID().replaceAll("-", "").toUpperCase();
}
