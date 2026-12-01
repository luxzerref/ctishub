import { prisma } from "@/lib/prisma";
import { assertVmPermission } from "@/modules/infrastructure/authorization";
import {
  decryptVmPassword,
  encryptVmPassword,
  type KeyProvider,
} from "@/modules/infrastructure/vm-credentials/crypto";

function toPrismaBytes(value: Buffer): Uint8Array<ArrayBuffer> {
  const buffer = new ArrayBuffer(value.byteLength);
  const bytes = new Uint8Array(buffer);
  bytes.set(value);
  return bytes;
}

export class VmCredentialMutationError extends Error {
  constructor(readonly code: "INVALID_INPUT" | "VM_ASSET_NOT_FOUND" | "CREDENTIAL_NOT_FOUND") {
    super(code);
    this.name = "VmCredentialMutationError";
  }
}

export type VmCredentialInput = {
  label: string;
  username: string | null;
  password: string;
};

export function parseVmCredentialInput(value: unknown): VmCredentialInput {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new VmCredentialMutationError("INVALID_INPUT");
  }
  const record = value as Record<string, unknown>;
  if (Object.keys(record).some((field) => !["label", "username", "password"].includes(field))) {
    throw new VmCredentialMutationError("INVALID_INPUT");
  }
  const password = record.password;
  const label = typeof record.label === "string" ? record.label.trim() : "";
  const username =
    record.username === null || record.username === undefined
      ? null
      : typeof record.username === "string"
        ? record.username.trim() || null
        : undefined;
  if (
    !label ||
    label.length > 120 ||
    username === undefined ||
    (username !== null && username.length > 160) ||
    typeof password !== "string" ||
    password.length === 0 ||
    Buffer.byteLength(password, "utf8") > 4096
  ) {
    throw new VmCredentialMutationError("INVALID_INPUT");
  }
  return { label, username, password };
}

export async function createVmCredential(
  vmAssetId: string,
  input: VmCredentialInput,
  actorId: string,
  keyProvider: KeyProvider,
): Promise<string> {
  const encrypted = await encryptVmPassword(input.password, vmAssetId, keyProvider);
  return prisma.$transaction(async (transaction) => {
    await assertVmPermission(transaction, actorId, "vm-credentials:set");
    const vmAsset = await transaction.vmAsset.findFirst({
      where: { id: vmAssetId, archivedAt: null },
      select: { id: true },
    });
    if (!vmAsset) throw new VmCredentialMutationError("VM_ASSET_NOT_FOUND");

    const credential = await transaction.vmCredential.create({
      data: {
        vmAssetId,
        label: input.label,
        username: input.username,
        encryptedPassword: toPrismaBytes(encrypted.ciphertext),
        passwordNonce: toPrismaBytes(encrypted.passwordNonce),
        passwordAuthTag: toPrismaBytes(encrypted.passwordAuthTag),
        wrappedDek: toPrismaBytes(encrypted.wrappedDek),
        wrapNonce: toPrismaBytes(encrypted.wrapNonce),
        wrapAuthTag: toPrismaBytes(encrypted.wrapAuthTag),
        keyVersion: encrypted.keyVersion,
      },
      select: { id: true },
    });
    await transaction.auditLog.create({
      data: {
        actorId,
        action: "vm_credential.created",
        entityType: "vm_credential",
        entityId: credential.id,
        details: { vm_asset_id: vmAssetId, changed_fields: ["label", "username", "password"] },
      },
    });
    return credential.id;
  });
}

export async function rotateVmCredential(
  vmAssetId: string,
  credentialId: string,
  input: VmCredentialInput,
  actorId: string,
  keyProvider: KeyProvider,
): Promise<boolean> {
  const encrypted = await encryptVmPassword(input.password, vmAssetId, keyProvider);
  return prisma.$transaction(async (transaction) => {
    await assertVmPermission(transaction, actorId, "vm-credentials:set");
    const vmAsset = await transaction.vmAsset.findFirst({
      where: { id: vmAssetId, archivedAt: null },
      select: { id: true },
    });
    if (!vmAsset) throw new VmCredentialMutationError("VM_ASSET_NOT_FOUND");
    const existing = await transaction.vmCredential.findFirst({
      where: { id: credentialId, vmAssetId },
      select: { id: true },
    });
    if (!existing) return false;
    await transaction.vmCredential.update({
      where: { id: credentialId },
      data: {
        label: input.label,
        username: input.username,
        encryptedPassword: toPrismaBytes(encrypted.ciphertext),
        passwordNonce: toPrismaBytes(encrypted.passwordNonce),
        passwordAuthTag: toPrismaBytes(encrypted.passwordAuthTag),
        wrappedDek: toPrismaBytes(encrypted.wrappedDek),
        wrapNonce: toPrismaBytes(encrypted.wrapNonce),
        wrapAuthTag: toPrismaBytes(encrypted.wrapAuthTag),
        keyVersion: encrypted.keyVersion,
      },
    });
    await transaction.auditLog.create({
      data: {
        actorId,
        action: "vm_credential.rotated",
        entityType: "vm_credential",
        entityId: credentialId,
        details: { vm_asset_id: vmAssetId, changed_fields: ["label", "username", "password"] },
      },
    });
    return true;
  });
}

export async function revealVmCredential(
  vmAssetId: string,
  credentialId: string,
  actorId: string,
  keyProvider: KeyProvider,
): Promise<string | null> {
  await assertVmPermission(prisma, actorId, "vm-credentials:reveal");
  const vmAsset = await prisma.vmAsset.findFirst({
    where: { id: vmAssetId, archivedAt: null },
    select: { id: true },
  });
  if (!vmAsset) return null;
  const credential = await prisma.vmCredential.findFirst({
    where: { id: credentialId, vmAssetId },
    select: {
      id: true,
      encryptedPassword: true,
      passwordNonce: true,
      passwordAuthTag: true,
      wrappedDek: true,
      wrapNonce: true,
      wrapAuthTag: true,
      keyVersion: true,
    },
  });
  if (!credential) return null;

  let plaintext: string;
  try {
    plaintext = await decryptVmPassword(
      {
        ciphertext: Buffer.from(credential.encryptedPassword),
        passwordNonce: Buffer.from(credential.passwordNonce),
        passwordAuthTag: Buffer.from(credential.passwordAuthTag),
        wrappedDek: Buffer.from(credential.wrappedDek),
        wrapNonce: Buffer.from(credential.wrapNonce),
        wrapAuthTag: Buffer.from(credential.wrapAuthTag),
        keyVersion: credential.keyVersion,
      },
      vmAssetId,
      keyProvider,
    );
  } catch (error) {
    await prisma.auditLog.create({
      data: {
        actorId,
        action: "vm_credential.reveal_failed",
        entityType: "vm_credential",
        entityId: credentialId,
        details: { vm_asset_id: vmAssetId, reason_code: "decryption_failed" },
      },
    });
    throw error;
  }

  await prisma.auditLog.create({
    data: {
      actorId,
      action: "vm_credential.revealed",
      entityType: "vm_credential",
      entityId: credentialId,
      details: { vm_asset_id: vmAssetId },
    },
  });
  return plaintext;
}

export async function auditVmCredentialReauthenticationFailure(
  vmAssetId: string,
  credentialId: string,
  actorId: string,
): Promise<void> {
  await prisma.auditLog.create({
    data: {
      actorId,
      action: "vm_credential.reveal_denied",
      entityType: "vm_credential",
      entityId: credentialId,
      details: { vm_asset_id: vmAssetId, reason_code: "reauthentication_failed" },
    },
  });
}

export async function auditVmCredentialRevealAttempt(
  vmAssetId: string,
  credentialId: string,
  actorId: string,
): Promise<void> {
  await prisma.auditLog.create({
    data: {
      actorId,
      action: "vm_credential.reveal_attempted",
      entityType: "vm_credential",
      entityId: credentialId,
      details: { vm_asset_id: vmAssetId },
    },
  });
}
