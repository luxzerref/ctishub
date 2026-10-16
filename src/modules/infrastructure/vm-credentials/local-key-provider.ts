import { constants } from "node:fs";
import { lstat, open } from "node:fs/promises";
import { join, resolve } from "node:path";

import {
  vmCredentialKeyBytes,
  type EncryptionKey,
  type KeyProvider,
} from "@/modules/infrastructure/vm-credentials/crypto";

export class LocalKeyProviderError extends Error {
  constructor(readonly code: "KEY_PROVIDER_NOT_CONFIGURED" | "KEY_FILE_UNAVAILABLE") {
    super(code);
    this.name = "LocalKeyProviderError";
  }
}

function parseVersion(value: string | undefined): number {
  if (!value || !/^[1-9]\d{0,8}$/.test(value)) {
    throw new LocalKeyProviderError("KEY_PROVIDER_NOT_CONFIGURED");
  }
  const version = Number(value);
  if (!Number.isSafeInteger(version)) {
    throw new LocalKeyProviderError("KEY_PROVIDER_NOT_CONFIGURED");
  }
  return version;
}

function assertPrivateOwner(mode: number, owner: number): void {
  const processUserId = process.getuid?.();
  if ((mode & 0o077) !== 0 || processUserId === undefined || owner !== processUserId) {
    throw new LocalKeyProviderError("KEY_FILE_UNAVAILABLE");
  }
}

export class LocalFileKeyProvider implements KeyProvider {
  constructor(
    private readonly keyDirectory: string,
    private readonly currentVersion: number,
  ) {
    if (!Number.isSafeInteger(currentVersion) || currentVersion < 1) {
      throw new LocalKeyProviderError("KEY_PROVIDER_NOT_CONFIGURED");
    }
  }

  static fromEnvironment(): LocalFileKeyProvider {
    const directory = process.env.CTIS_VM_CREDENTIAL_KEY_DIR;
    if (!directory) {
      throw new LocalKeyProviderError("KEY_PROVIDER_NOT_CONFIGURED");
    }
    return new LocalFileKeyProvider(
      directory,
      parseVersion(process.env.CTIS_VM_CREDENTIAL_CURRENT_KEY_VERSION),
    );
  }

  async getCurrentKey(): Promise<EncryptionKey> {
    return { version: this.currentVersion, key: await this.readKey(this.currentVersion) };
  }

  async getKey(version: number): Promise<Buffer | null> {
    if (!Number.isSafeInteger(version) || version < 1) return null;
    try {
      return await this.readKey(version);
    } catch {
      return null;
    }
  }

  private async readKey(version: number): Promise<Buffer> {
    const directory = resolve(this.keyDirectory);
    const directoryInfo = await lstat(directory).catch(() => null);
    if (!directoryInfo?.isDirectory() || directoryInfo.isSymbolicLink()) {
      throw new LocalKeyProviderError("KEY_FILE_UNAVAILABLE");
    }
    assertPrivateOwner(directoryInfo.mode, directoryInfo.uid);

    const path = join(directory, `kek-v${version}.key`);
    let handle;
    try {
      handle = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
      const info = await handle.stat();
      if (!info.isFile() || info.size !== vmCredentialKeyBytes) {
        throw new LocalKeyProviderError("KEY_FILE_UNAVAILABLE");
      }
      assertPrivateOwner(info.mode, info.uid);
      const key = await handle.readFile();
      if (key.byteLength !== vmCredentialKeyBytes) {
        key.fill(0);
        throw new LocalKeyProviderError("KEY_FILE_UNAVAILABLE");
      }
      return key;
    } catch {
      throw new LocalKeyProviderError("KEY_FILE_UNAVAILABLE");
    } finally {
      await handle?.close().catch(() => undefined);
    }
  }
}
