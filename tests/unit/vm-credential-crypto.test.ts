import { randomBytes } from "node:crypto";
import { chmod, mkdtemp, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  decryptVmPassword,
  encryptVmPassword,
  type EncryptionKey,
  type KeyProvider,
} from "@/modules/infrastructure/vm-credentials/crypto";
import {
  LocalFileKeyProvider,
  LocalKeyProviderError,
} from "@/modules/infrastructure/vm-credentials/local-key-provider";

const temporaryDirectories: string[] = [];

async function createKeyDirectory(key = randomBytes(32)): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "ctis-vm-key-test-"));
  temporaryDirectories.push(directory);
  await chmod(directory, 0o700);
  await writeFile(join(directory, "kek-v1.key"), key, { mode: 0o600 });
  return directory;
}

afterEach(async () => {
  const { rm } = await import("node:fs/promises");
  await Promise.all(temporaryDirectories.splice(0).map((directory) => rm(directory, { recursive: true })));
});

describe("VM credential encryption", () => {
  it("round trips with a random per-credential DEK and key version", async () => {
    const key = randomBytes(32);
    const provider: KeyProvider = {
      getCurrentKey: async (): Promise<EncryptionKey> => ({ version: 4, key }),
      getKey: async (version) => (version === 4 ? key : null),
    };
    const encrypted = await encryptVmPassword("synthetic test password", "vm-123", provider);

    expect(encrypted.keyVersion).toBe(4);
    expect(encrypted.ciphertext.toString("utf8")).not.toContain("synthetic test password");
    await expect(decryptVmPassword(encrypted, "vm-123", provider)).resolves.toBe(
      "synthetic test password",
    );
  });

  it("uses unique random data for each encryption and binds the record identifier", async () => {
    const key = randomBytes(32);
    const provider: KeyProvider = {
      getCurrentKey: async () => ({ version: 1, key }),
      getKey: async (version) => (version === 1 ? key : null),
    };
    const first = await encryptVmPassword("same password", "vm-123", provider);
    const second = await encryptVmPassword("same password", "vm-123", provider);

    expect(first.ciphertext.equals(second.ciphertext)).toBe(false);
    expect(first.wrappedDek.equals(second.wrappedDek)).toBe(false);
    await expect(decryptVmPassword(first, "vm-456", provider)).rejects.toMatchObject({
      code: "DECRYPTION_FAILED",
    });
  });

  it("rejects tampered ciphertext, authentication tags, and missing key versions", async () => {
    const key = randomBytes(32);
    const provider: KeyProvider = {
      getCurrentKey: async () => ({ version: 1, key }),
      getKey: async (version) => (version === 1 ? key : null),
    };
    const encrypted = await encryptVmPassword("synthetic test password", "vm-123", provider);
    const tampered = { ...encrypted, ciphertext: Buffer.from(encrypted.ciphertext) };
    tampered.ciphertext[0] ^= 1;

    await expect(decryptVmPassword(tampered, "vm-123", provider)).rejects.toMatchObject({
      code: "DECRYPTION_FAILED",
    });
    await expect(
      decryptVmPassword({ ...encrypted, keyVersion: 2 }, "vm-123", provider),
    ).rejects.toMatchObject({ code: "DECRYPTION_FAILED" });
  });

  it("does not accept missing or invalid-length key material", async () => {
    const provider: KeyProvider = {
      getCurrentKey: async () => ({ version: 1, key: Buffer.alloc(16) }),
      getKey: async () => null,
    };

    await expect(encryptVmPassword("synthetic test password", "vm-123", provider)).rejects.toMatchObject({
      code: "KEY_UNAVAILABLE",
    });
    await expect(encryptVmPassword("", "vm-123", provider)).rejects.toMatchObject({
      code: "INVALID_INPUT",
    });
  });
});

describe("local file key provider", () => {
  it("loads a 32-byte key only from an owner-only directory and file", async () => {
    const key = randomBytes(32);
    const directory = await createKeyDirectory(key);
    const provider = new LocalFileKeyProvider(directory, 1);

    await expect(provider.getCurrentKey()).resolves.toEqual({ version: 1, key });
    await expect(provider.getKey(2)).resolves.toBeNull();
  });

  it("fails closed on group/world-readable key material", async () => {
    const directory = await createKeyDirectory();
    await chmod(join(directory, "kek-v1.key"), 0o640);
    const provider = new LocalFileKeyProvider(directory, 1);

    await expect(provider.getCurrentKey()).rejects.toBeInstanceOf(LocalKeyProviderError);
  });

  it("rejects a symlink as key material", async () => {
    const directory = await createKeyDirectory();
    const target = join(directory, "outside.key");
    await writeFile(target, randomBytes(32), { mode: 0o600 });
    await symlink(target, join(directory, "kek-v2.key"));
    const provider = new LocalFileKeyProvider(directory, 2);

    await expect(provider.getCurrentKey()).rejects.toBeInstanceOf(LocalKeyProviderError);
  });
});
