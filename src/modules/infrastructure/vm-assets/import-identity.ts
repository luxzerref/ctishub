import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import type { VmAssetInput } from "@/modules/infrastructure/vm-assets/contract";

/** Stable replay key for code-free imports. Hostname is preferred to name. */
export function vmImportIdentity(input: Pick<VmAssetInput, "name" | "hostname">): string {
  const hostname = input.hostname?.trim().toLowerCase();
  const name = input.name?.trim().toLowerCase();
  const key = hostname ? ["hostname", hostname] : ["name", name ?? ""];
  return "ID_" + createHash("sha256").update(JSON.stringify(key)).digest("hex").slice(0, 32).toUpperCase();
}
export function vmImportConflictWhere(input: Pick<VmAssetInput, "name" | "hostname">): Prisma.VmAssetWhereInput {
  return input.hostname?.trim()
    ? { hostname: { equals: input.hostname.trim(), mode: "insensitive" } }
    : { name: { equals: input.name?.trim() ?? "", mode: "insensitive" } };
}
