import { isIP } from "node:net";

export class VmAssetInputError extends Error {
  constructor(
    readonly code: "INVALID_BODY" | "INVALID_FIELD" | "REQUIRED_FIELD" | "EMPTY_UPDATE",
    readonly field?: string,
  ) {
    super(code);
    this.name = "VmAssetInputError";
  }
}

export type VmAssetInput = {
  assetCode?: string;
  name?: string;
  hostname?: string | null;
  ipAddress?: string | null;
  username?: string | null;
  operatingSystem?: string | null;
  hypervisor?: string | null;
  environment?: string | null;
  vCPU?: number | null;
  ramGB?: string | null;
  storageGB?: string | null;
  status?: string;
  notes?: string | null;
  location?: string | null;
  owner?: string | null;
};

const allowedFields = new Set([
  "asset_code",
  "name",
  "hostname",
  "ip_address",
  "username",
  "operating_system",
  "hypervisor",
  "environment",
  "v_cpu",
  "ram_gb",
  "storage_gb",
  "status",
  "notes",
  "location",
  "owner",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readText(value: unknown, field: string, maximum: number, nullable = false): string | null {
  if (value === null && nullable) return null;
  if (typeof value !== "string") throw new VmAssetInputError("INVALID_FIELD", field);
  const normalized = value.trim();
  if (!normalized && nullable) return null;
  if (!normalized || normalized.length > maximum)
    throw new VmAssetInputError("INVALID_FIELD", field);
  return normalized;
}

function readCapacity(value: unknown, field: string): string | null {
  if (value === null) return null;
  if (
    (typeof value !== "number" && typeof value !== "string") ||
    !/^\d{1,8}(?:\.\d{1,2})?$/.test(String(value))
  ) {
    throw new VmAssetInputError("INVALID_FIELD", field);
  }
  const capacity = Number(value);
  if (!Number.isFinite(capacity) || capacity <= 0)
    throw new VmAssetInputError("INVALID_FIELD", field);
  return capacity.toFixed(2);
}

export function parseVmAssetMutation(value: unknown, partial = false): VmAssetInput {
  if (!isRecord(value)) throw new VmAssetInputError("INVALID_BODY");
  for (const key of Object.keys(value)) {
    if (!allowedFields.has(key)) throw new VmAssetInputError("INVALID_FIELD", key);
  }
  if (!partial && (!("asset_code" in value) || !("name" in value))) {
    throw new VmAssetInputError("REQUIRED_FIELD");
  }
  if (partial && Object.keys(value).length === 0) throw new VmAssetInputError("EMPTY_UPDATE");

  const input: VmAssetInput = {};
  if ("asset_code" in value) {
    const assetCode = readText(value.asset_code, "asset_code", 64);
    if (!assetCode || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(assetCode)) {
      throw new VmAssetInputError("INVALID_FIELD", "asset_code");
    }
    input.assetCode = assetCode;
  }
  if ("name" in value) input.name = readText(value.name, "name", 160) ?? undefined;
  if ("hostname" in value) input.hostname = readText(value.hostname, "hostname", 253, true);
  if ("ip_address" in value) {
    const ipAddress = readText(value.ip_address, "ip_address", 45, true);
    if (ipAddress && isIP(ipAddress) === 0)
      throw new VmAssetInputError("INVALID_FIELD", "ip_address");
    input.ipAddress = ipAddress;
  }
  if ("username" in value) input.username = readText(value.username, "username", 160, true);
  if ("operating_system" in value) {
    input.operatingSystem = readText(value.operating_system, "operating_system", 120, true);
  }
  if ("hypervisor" in value) input.hypervisor = readText(value.hypervisor, "hypervisor", 120, true);
  if ("environment" in value)
    input.environment = readText(value.environment, "environment", 80, true);
  if ("v_cpu" in value) {
    const vCPU = value.v_cpu;
    if (vCPU === null) {
      input.vCPU = null;
    } else {
      if (typeof vCPU !== "number" || !Number.isSafeInteger(vCPU) || vCPU < 1 || vCPU > 4096) {
        throw new VmAssetInputError("INVALID_FIELD", "v_cpu");
      }
      input.vCPU = vCPU;
    }
  }
  if ("ram_gb" in value) input.ramGB = readCapacity(value.ram_gb, "ram_gb");
  if ("storage_gb" in value) input.storageGB = readCapacity(value.storage_gb, "storage_gb");
  if ("status" in value) input.status = readText(value.status, "status", 40) ?? undefined;
  if ("notes" in value) input.notes = readText(value.notes, "notes", 8000, true);
  if ("location" in value) input.location = readText(value.location, "location", 240, true);
  if ("owner" in value) input.owner = readText(value.owner, "owner", 160, true);
  return input;
}

export function parseVmAssetListQuery(searchParams: URLSearchParams): {
  limit: number;
  cursor?: string;
  status?: string;
} {
  const rawLimit = searchParams.get("limit");
  const limit = rawLimit ? Number(rawLimit) : 50;
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new VmAssetInputError("INVALID_FIELD", "limit");
  }
  const cursor = searchParams.get("cursor") ?? undefined;
  if (cursor && !/^[A-Za-z0-9_-]{1,64}$/.test(cursor)) {
    throw new VmAssetInputError("INVALID_FIELD", "cursor");
  }
  const status = searchParams.get("status") ?? undefined;
  if (status && status.length > 40) throw new VmAssetInputError("INVALID_FIELD", "status");
  return { limit, cursor, status };
}
