import argon2 from "argon2";
import type { HashOptions } from "argon2";

export const passwordHashOptions: HashOptions = {
  type: argon2.argon2id,
  memoryCost: 65_536,
  timeCost: 3,
  parallelism: 1,
  hashLength: 32,
};

export function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, passwordHashOptions);
}

export function verifyPassword(hash: string, password: string): Promise<boolean> {
  if (!hash.startsWith("$argon2id$")) {
    return Promise.resolve(false);
  }
  return argon2.verify(hash, password);
}
