import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  permission: vi.fn(), asset: vi.fn(), credentials: vi.fn(), audit: vi.fn(),
  transport: vi.fn(), key: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: {
  vmAsset: { findFirst: mocks.asset },
  vmCredential: { findMany: mocks.credentials },
  auditLog: { findMany: mocks.audit },
} }));
vi.mock("@/modules/auth/authorization", () => ({ requireServerPermission: mocks.permission }));
vi.mock("@/modules/infrastructure/vm-credentials/access", () => ({ isVmCredentialTransportEnabled: mocks.transport }));
vi.mock("@/modules/infrastructure/vm-credentials/local-key-provider", () => ({
  LocalFileKeyProvider: { fromEnvironment: () => ({ getCurrentKey: mocks.key }) },
}));
import { GET as history } from "@/app/api/v1/infrastructure/vm-assets/[id]/credential-history/route";
import { GET as status } from "@/app/api/v1/infrastructure/vm-assets/[id]/credential-status/route";

const context = { params: Promise.resolve({ id: "vm-1" }) };
const request = new Request("https://qa.example.invalid/api");
const actor = { id: "user-1", fullName: "Operator", email: "operator@example.invalid",
  permissions: new Set(["vm-assets:read", "vm-credentials:read", "administration:audit-read", "vm-credentials:set"]) };

describe("VM credential history and fail-closed readiness", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.permission.mockResolvedValue({ ok: true, actor });
    mocks.asset.mockResolvedValue({ id: "vm-1" });
    mocks.credentials.mockResolvedValue([{ id: "cred-1", label: "Test credential" }]);
    mocks.audit.mockResolvedValue([{ id: "log-1", action: "vm_credential.revealed", entityId: "cred-1",
      createdAt: new Date("2026-12-01T04:00:00Z"), actor: { fullName: "Operator" },
      details: { password: "NEVER_RETURN" }, message: "NEVER_RETURN" }]);
    mocks.transport.mockReturnValue(true);
    mocks.key.mockResolvedValue({ version: 1, key: Buffer.alloc(32, 1) });
    vi.stubEnv("CTIS_VM_CREDENTIALS_ENABLED", "true");
  });
  afterEach(() => vi.unstubAllEnvs());
  it("rejects history without audit permission before reading any asset or credential", async () => {
    mocks.permission.mockImplementation(async (p: string) => p === "administration:audit-read" ? { ok: false, status: 403 } : { ok: true, actor });
    expect((await history(request, context)).status).toBe(403);
    expect(mocks.asset).not.toHaveBeenCalled();
    expect(mocks.audit).not.toHaveBeenCalled();
  });
  it("limits history to the selected VM and whitelisted actions, returning metadata only", async () => {
    const response = await history(request, context);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const body = await response.json();
    expect(body.data).toEqual([{ id: "log-1", action: "vm_credential.revealed", activity: "Reveal berhasil",
      credential_label: "Test credential", actor_name: "Operator", created_at: "2026-12-01T04:00:00.000Z" }]);
    expect(mocks.credentials).toHaveBeenCalledWith({ where: { vmAssetId: "vm-1" }, select: { id: true, label: true } });
    expect(mocks.audit).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ entityType: "vm_credential", entityId: { in: ["cred-1"] },
        OR: expect.arrayContaining([{ details: { path: ["vm_asset_id"], equals: "vm-1" } }]) }), take: 100,
    }));
    expect(JSON.stringify(body)).not.toContain("NEVER_RETURN");
  });
  it("does not fabricate history for a VM without credentials", async () => {
    mocks.credentials.mockResolvedValue([]);
    expect(await (await history(request, context)).json()).toEqual({ data: [] });
    expect(mocks.audit).not.toHaveBeenCalled();
  });
  it("denies readiness for metadata-only users and leaves encryption keys untouched", async () => {
    mocks.permission.mockResolvedValue({ ok: true, actor: { ...actor, permissions: new Set(["vm-assets:read"]) } });
    expect((await status(request, context)).status).toBe(403);
    expect(mocks.key).not.toHaveBeenCalled();
  });
  it("distinguishes disabled vault, insecure transport and missing encryption key", async () => {
    vi.stubEnv("CTIS_VM_CREDENTIALS_ENABLED", "false");
    expect(await (await status(request, context)).json()).toEqual({ data: { ready: false, reason: "VAULT_DISABLED" } });
    vi.stubEnv("CTIS_VM_CREDENTIALS_ENABLED", "true");
    mocks.transport.mockReturnValue(false);
    expect(await (await status(request, context)).json()).toEqual({ data: { ready: false, reason: "SECURE_TRANSPORT_REQUIRED" } });
    expect(mocks.key).not.toHaveBeenCalled();
    mocks.transport.mockReturnValue(true);
    mocks.key.mockRejectedValueOnce(new Error("private path"));
    expect(await (await status(request, context)).json()).toEqual({ data: { ready: false, reason: "CREDENTIAL_STORAGE_UNAVAILABLE" } });
  });
  it("only returns readiness and wipes the temporary key buffer", async () => {
    const key = Buffer.alloc(32, 9);
    mocks.key.mockResolvedValueOnce({ version: 1, key });
    expect(await (await status(request, context)).json()).toEqual({ data: { ready: true, reason: null } });
    expect(key.equals(Buffer.alloc(32))).toBe(true);
  });
});
