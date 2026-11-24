/** Whitelist status is based on the most recent formal request, not IP inventory alone. */
export type WhitelistStatus =
  "approved" | "pending" | "expired" | "rejected" | "not_requested";

export function resolveWhitelistStatus(
  latest: { status: string; validUntil: Date | null } | undefined | null,
  now: Date = new Date(),
): WhitelistStatus {
  if (!latest) return "not_requested";
  if (latest.status === "approved") {
    return latest.validUntil && latest.validUntil < now ? "expired" : "approved";
  }
  if (latest.status === "pending") return "pending";
  if (latest.status === "rejected") return "rejected";
  // Unknown/cancelled status is never interpreted as approved.
  return "expired";
}
