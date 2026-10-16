import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export const vmCredentialKeyBytes = 32;
const nonceBytes = 12;
const authTagBytes = 16;
const maximumPasswordBytes = 4096;

export type EncryptionKey = {
  version: number;
  key: Buffer;
};

export interface KeyProvider {
  getCurrentKey(): Promise<EncryptionKey>;
  getKey(version: number): Promise<Buffer | null>;
}

export type EncryptedVmCredential = {
  ciphertext: Buffer;
  passwordNonce: Buffer;
  passwordAuthTag: Buffer;
  wrappedDek: Buffer;
  wrapNonce: Buffer;
  wrapAuthTag: Buffer;
  keyVersion: number;
};

export class CredentialCryptoError extends Error {
  constructor(readonly code: "INVALID_INPUT" | "KEY_UNAVAILABLE" | "DECRYPTION_FAILED") {
    super(code);
    this.name = "CredentialCryptoError";
  }
}

function aad(assetId: string, purpose: "password" | "dek"): Buffer {
  if (typeof assetId !== "string" || assetId.length === 0 || assetId.length > 128) {
    throw new CredentialCryptoError("INVALID_INPUT");
  }
  return Buffer.from(`ctis:vm-credential:v1:${purpose}:${assetId}`, "utf8");
}

function assertKey(key: Buffer): void {
  if (!Buffer.isBuffer(key) || key.byteLength !== vmCredentialKeyBytes) {
    throw new CredentialCryptoError("KEY_UNAVAILABLE");
  }
}

export async function encryptVmPassword(
  password: string,
  assetId: string,
  keyProvider: KeyProvider,
): Promise<EncryptedVmCredential> {
  if (
    typeof password !== "string" ||
    Buffer.byteLength(password, "utf8") === 0 ||
    Buffer.byteLength(password, "utf8") > maximumPasswordBytes
  ) {
    throw new CredentialCryptoError("INVALID_INPUT");
  }
  const passwordAad = aad(assetId, "password");
  const dekAad = aad(assetId, "dek");

  let currentKey: EncryptionKey;
  try {
    currentKey = await keyProvider.getCurrentKey();
    assertKey(currentKey.key);
    if (!Number.isSafeInteger(currentKey.version) || currentKey.version < 1) {
      throw new CredentialCryptoError("KEY_UNAVAILABLE");
    }
  } catch {
    throw new CredentialCryptoError("KEY_UNAVAILABLE");
  }

  const dek = randomBytes(vmCredentialKeyBytes);
  const passwordNonce = randomBytes(nonceBytes);
  const passwordCipher = createCipheriv("aes-256-gcm", dek, passwordNonce);
  passwordCipher.setAAD(passwordAad);
  const ciphertext = Buffer.concat([
    passwordCipher.update(password, "utf8"),
    passwordCipher.final(),
  ]);
  const passwordAuthTag = passwordCipher.getAuthTag();

  const wrapNonce = randomBytes(nonceBytes);
  const wrapCipher = createCipheriv("aes-256-gcm", currentKey.key, wrapNonce);
  wrapCipher.setAAD(dekAad);
  const wrappedDek = Buffer.concat([wrapCipher.update(dek), wrapCipher.final()]);
  const wrapAuthTag = wrapCipher.getAuthTag();
  dek.fill(0);

  return {
    ciphertext,
    passwordNonce,
    passwordAuthTag,
    wrappedDek,
    wrapNonce,
    wrapAuthTag,
    keyVersion: currentKey.version,
  };
}

export async function decryptVmPassword(
  encrypted: EncryptedVmCredential,
  assetId: string,
  keyProvider: KeyProvider,
): Promise<string> {
  try {
    const passwordAad = aad(assetId, "password");
    const dekAad = aad(assetId, "dek");
    if (
      !Number.isSafeInteger(encrypted.keyVersion) ||
      encrypted.keyVersion < 1 ||
      encrypted.passwordNonce.byteLength !== nonceBytes ||
      encrypted.passwordAuthTag.byteLength !== authTagBytes ||
      encrypted.wrapNonce.byteLength !== nonceBytes ||
      encrypted.wrapAuthTag.byteLength !== authTagBytes ||
      encrypted.wrappedDek.byteLength !== vmCredentialKeyBytes
    ) {
      throw new Error();
    }

    const kek = await keyProvider.getKey(encrypted.keyVersion);
    if (!kek || !Buffer.isBuffer(kek) || kek.byteLength !== vmCredentialKeyBytes) {
      throw new Error();
    }
    const dekDecipher = createDecipheriv("aes-256-gcm", kek, encrypted.wrapNonce);
    dekDecipher.setAAD(dekAad);
    dekDecipher.setAuthTag(encrypted.wrapAuthTag);
    const dek = Buffer.concat([
      dekDecipher.update(encrypted.wrappedDek),
      dekDecipher.final(),
    ]);
    if (dek.byteLength !== vmCredentialKeyBytes) {
      dek.fill(0);
      throw new Error();
    }

    try {
      const passwordDecipher = createDecipheriv("aes-256-gcm", dek, encrypted.passwordNonce);
      passwordDecipher.setAAD(passwordAad);
      passwordDecipher.setAuthTag(encrypted.passwordAuthTag);
      return Buffer.concat([
        passwordDecipher.update(encrypted.ciphertext),
        passwordDecipher.final(),
      ]).toString("utf8");
    } finally {
      dek.fill(0);
    }
  } catch {
    throw new CredentialCryptoError("DECRYPTION_FAILED");
  }
}
