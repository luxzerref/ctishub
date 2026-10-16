import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findUnique: vi.fn() },
    vmAsset: { findFirst: vi.fn() },
    vmCredential: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(),
  },
}));

vi.mock("@/modules/auth/password", () => ({ verifyPassword: vi.fn() }));

import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/modules/auth/password";
import { assertVmPermission, VmAuthorizationError } from "@/modules/infrastructure/authorization";
import {
  isVmCredentialTransportEnabled,
  verifyVmCredentialReauthentication,
} from "@/modules/infrastructure/vm-credentials/access";
import {
  auditVmCredentialRevealAttempt,
  revealVmCredential,
} from "@/modules/infrastructure/vm-credentials/mutations";
import {
  encryptVmPassword,
  type KeyProvider,
} from "@/modules/infrastructure/vm-credentials/crypto";

describe("VM credential access controls", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.CTIS_VM_CREDENTIALS_ENABLED;
    delete process.env.CTIS_TRUST_PROXY_TLS;
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      isActive: true,
      roles: [{ role: { permissions: [{ permission: { code: "vm-credentials:reveal" } }] } }],
    } as never);
    vi.mocked(prisma.$transaction).mockImplementation(async (callback) =>
      callback({
        user: prisma.user,
        vmAsset: prisma.vmAsset,
        vmCredential: prisma.vmCredential,
        auditLog: prisma.auditLog,
      } as never),
    );
  });

  it("keeps credential set/reveal disabled by default and rejects untrusted HTTP", () => {
    expect(isVmCredentialTransportEnabled(new Request("http://ctis.internal/api"))).toBe(false);
    process.env.CTIS_VM_CREDENTIALS_ENABLED = "true";
    expect(isVmCredentialTransportEnabled(new Request("http://ctis.internal/api"))).toBe(false);
    expect(
      isVmCredentialTransportEnabled(
        new Request("http://ctis.internal/api", { headers: { "x-forwarded-proto": "https" } }),
      ),
    ).toBe(false);
  });

  it("accepts HTTPS only when the feature is explicitly enabled", () => {
    process.env.CTIS_VM_CREDENTIALS_ENABLED = "true";
    expect(isVmCredentialTransportEnabled(new Request("https://ctis.internal/api"))).toBe(true);
    process.env.CTIS_TRUST_PROXY_TLS = "true";
    expect(
      isVmCredentialTransportEnabled(
        new Request("http://ctis.internal/api", { headers: { "x-forwarded-proto": "https" } }),
      ),
    ).toBe(true);
    expect(
      isVmCredentialTransportEnabled(
        new Request("http://ctis.internal/api", {
          headers: { "x-forwarded-proto": "https, http" },
        }),
      ),
    ).toBe(false);
  });

  it("requires an active account and valid password for reveal step-up", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      isActive: true,
      passwordHash: "encoded-hash",
    } as never);
    vi.mocked(verifyPassword).mockResolvedValue(false);

    await expect(verifyVmCredentialReauthentication("user-1", "wrong")).resolves.toBe(false);
    expect(verifyPassword).toHaveBeenCalledWith("encoded-hash", "wrong");
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: "user-1" },
      select: { isActive: true, passwordHash: true },
    });
    await expect(verifyVmCredentialReauthentication("user-1", "")).resolves.toBe(false);
  });

  it("denies service-level mutations unless the active actor has the exact permission", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      isActive: true,
      roles: [{ role: { permissions: [{ permission: { code: "vm-assets:read" } }] } }],
    } as never);

    await expect(assertVmPermission(prisma, "user-1", "vm-assets:create")).rejects.toBeInstanceOf(
      VmAuthorizationError,
    );
  });

  it("writes only ciphertext and wrapped key material for credential creation", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      isActive: true,
      roles: [{ role: { permissions: [{ permission: { code: "vm-credentials:set" } }] } }],
    } as never);
    vi.mocked(prisma.vmAsset.findFirst).mockResolvedValue({ id: "vm-1" } as never);
    vi.mocked(prisma.vmCredential.create).mockResolvedValue({ id: "credential-1" } as never);

    const { createVmCredential } =
      await import("@/modules/infrastructure/vm-credentials/mutations");
    const password = "synthetic-vm-password";
    const key = Buffer.alloc(32, 7);
    const keyProvider: KeyProvider = {
      getCurrentKey: async () => ({ version: 1, key }),
      getKey: async () => key,
    };
    await createVmCredential(
      "vm-1",
      { label: "administrator", username: "admin", password },
      "user-1",
      keyProvider,
    );

    const createData = vi.mocked(prisma.vmCredential.create).mock.calls[0][0].data;
    expect(createData).not.toHaveProperty("password");
    expect(Buffer.from(createData.encryptedPassword).toString("utf8")).not.toContain(password);
    for (const field of [
      "encryptedPassword",
      "passwordNonce",
      "passwordAuthTag",
      "wrappedDek",
      "wrapNonce",
      "wrapAuthTag",
    ] as const) {
      expect(createData[field]).toBeInstanceOf(Uint8Array);
      expect(createData[field].buffer).toBeInstanceOf(ArrayBuffer);
    }
    expect(createData).toMatchObject({
      vmAssetId: "vm-1",
      label: "administrator",
      keyVersion: 1,
    });
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "vm_credential.created" }),
      }),
    );
  });

  it("records reveal access and never returns plaintext if the audit write fails", async () => {
    vi.mocked(prisma.vmAsset.findFirst).mockResolvedValue({ id: "vm-1" } as never);
    const key = Buffer.alloc(32, 7);
    const keyProvider: KeyProvider = {
      getCurrentKey: async () => ({ version: 1, key }),
      getKey: async () => key,
    };
    const encrypted = await encryptVmPassword("synthetic-vm-password", "vm-1", keyProvider);
    vi.mocked(prisma.vmCredential.findFirst).mockResolvedValue({
      id: "credential-1",
      encryptedPassword: encrypted.ciphertext,
      passwordNonce: encrypted.passwordNonce,
      passwordAuthTag: encrypted.passwordAuthTag,
      wrappedDek: encrypted.wrappedDek,
      wrapNonce: encrypted.wrapNonce,
      wrapAuthTag: encrypted.wrapAuthTag,
      keyVersion: encrypted.keyVersion,
    } as never);
    vi.mocked(prisma.auditLog.create).mockResolvedValue({} as never);

    await auditVmCredentialRevealAttempt("vm-1", "credential-1", "user-1");
    await expect(revealVmCredential("vm-1", "credential-1", "user-1", keyProvider)).resolves.toBe(
      "synthetic-vm-password",
    );
    expect(prisma.auditLog.create).toHaveBeenLastCalledWith({
      data: {
        actorId: "user-1",
        action: "vm_credential.revealed",
        entityType: "vm_credential",
        entityId: "credential-1",
        details: { vm_asset_id: "vm-1" },
      },
    });

    vi.mocked(prisma.auditLog.create).mockRejectedValue(new Error("audit database unavailable"));
    await expect(revealVmCredential("vm-1", "credential-1", "user-1", keyProvider)).rejects.toThrow(
      "audit database unavailable",
    );
  });
});
