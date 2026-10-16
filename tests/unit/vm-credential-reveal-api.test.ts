import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireServerPermission: vi.fn(),
  isVmCredentialTransportEnabled: vi.fn(),
  verifyVmCredentialReauthentication: vi.fn(),
  auditVmCredentialRevealAttempt: vi.fn(),
  auditVmCredentialReauthenticationFailure: vi.fn(),
  revealVmCredential: vi.fn(),
}));

vi.mock("@/modules/auth/authorization", () => ({
  requireServerPermission: mocks.requireServerPermission,
}));
vi.mock("@/modules/infrastructure/vm-credentials/access", () => ({
  isVmCredentialTransportEnabled: mocks.isVmCredentialTransportEnabled,
  verifyVmCredentialReauthentication: mocks.verifyVmCredentialReauthentication,
}));
vi.mock("@/modules/infrastructure/vm-credentials/local-key-provider", () => ({
  LocalFileKeyProvider: { fromEnvironment: vi.fn(() => ({ keyProvider: true })) },
}));
vi.mock("@/modules/infrastructure/vm-credentials/mutations", () => ({
  auditVmCredentialRevealAttempt: mocks.auditVmCredentialRevealAttempt,
  auditVmCredentialReauthenticationFailure: mocks.auditVmCredentialReauthenticationFailure,
  revealVmCredential: mocks.revealVmCredential,
}));

import { POST } from "@/app/api/v1/infrastructure/vm-assets/[id]/credentials/[credentialId]/reveal/route";

const context = { params: Promise.resolve({ id: "vm-1", credentialId: "cred-1" }) };
const actor = {
  id: "user-1",
  email: "user@example.invalid",
  fullName: "Test User",
  permissions: new Set(),
};

describe("VM credential reveal API security", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireServerPermission.mockResolvedValue({ ok: true, actor });
    mocks.isVmCredentialTransportEnabled.mockReturnValue(true);
    mocks.verifyVmCredentialReauthentication.mockResolvedValue(true);
    mocks.auditVmCredentialRevealAttempt.mockResolvedValue(undefined);
    mocks.auditVmCredentialReauthenticationFailure.mockResolvedValue(undefined);
    mocks.revealVmCredential.mockResolvedValue("synthetic-secret");
  });

  it("denies a caller without the dedicated reveal permission", async () => {
    mocks.requireServerPermission.mockResolvedValue({ ok: false, status: 403 });
    const response = await POST(
      new Request("https://ctis.internal/api", {
        method: "POST",
        body: JSON.stringify({ reauth_password: "password" }),
      }),
      context,
    );

    expect(response.status).toBe(403);
    expect(mocks.isVmCredentialTransportEnabled).not.toHaveBeenCalled();
    expect(mocks.revealVmCredential).not.toHaveBeenCalled();
  });

  it("fails closed when secure transport is unavailable", async () => {
    mocks.isVmCredentialTransportEnabled.mockReturnValue(false);
    const response = await POST(
      new Request("http://ctis.internal/api", {
        method: "POST",
        body: JSON.stringify({ reauth_password: "password" }),
      }),
      context,
    );

    expect(response.status).toBe(503);
    expect(mocks.verifyVmCredentialReauthentication).not.toHaveBeenCalled();
    expect(mocks.revealVmCredential).not.toHaveBeenCalled();
  });

  it("requires password step-up, records denial, and never decrypts on failure", async () => {
    mocks.verifyVmCredentialReauthentication.mockResolvedValue(false);
    const response = await POST(
      new Request("https://ctis.internal/api", {
        method: "POST",
        body: JSON.stringify({ reauth_password: "wrong-password" }),
      }),
      context,
    );

    expect(response.status).toBe(403);
    expect(mocks.auditVmCredentialReauthenticationFailure).toHaveBeenCalledWith(
      "vm-1",
      "cred-1",
      "user-1",
    );
    expect(mocks.revealVmCredential).not.toHaveBeenCalled();
  });

  it("audits and reveals only after permission, secure transport, and step-up", async () => {
    const response = await POST(
      new Request("https://ctis.internal/api", {
        method: "POST",
        body: JSON.stringify({ reauth_password: "current-password" }),
      }),
      context,
    );

    expect(response.status).toBe(200);
    expect(mocks.auditVmCredentialRevealAttempt).toHaveBeenCalledWith("vm-1", "cred-1", "user-1");
    expect(mocks.revealVmCredential).toHaveBeenCalledWith(
      "vm-1",
      "cred-1",
      "user-1",
      expect.objectContaining({ keyProvider: true }),
    );
    await expect(response.json()).resolves.toEqual({ data: { password: "synthetic-secret" } });
  });
});
