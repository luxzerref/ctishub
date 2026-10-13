import { timingSafeEqual } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

import nextEnv from "@next/env";

import { AdministratorBootstrapError } from "@/modules/auth/bootstrap-errors";

const { loadEnvConfig } = nextEnv;

const allowedDatabase = "ctis_management_dev";
const allowedHosts = new Set(["localhost", "127.0.0.1", "::1"]);

class OperatorInputError extends Error {}

let diagnosticStage = "load_environment";

function assertLocalDevelopmentTarget(): void {
  if (process.env.NODE_ENV === "production" || process.env.NODE_ENV === "test") {
    throw new OperatorInputError("Administrator bootstrap is permitted only from a local operator session.");
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new OperatorInputError("DATABASE_URL must be configured for the local development database.");
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(databaseUrl);
  } catch {
    throw new OperatorInputError("DATABASE_URL must be a valid PostgreSQL URL.");
  }

  const databaseName = decodeURIComponent(parsedUrl.pathname.replace(/^\/+/, ""));
  if (
    !["postgres:", "postgresql:"].includes(parsedUrl.protocol) ||
    databaseName !== allowedDatabase ||
    !allowedHosts.has(parsedUrl.hostname)
  ) {
    throw new OperatorInputError("Bootstrap is restricted to the local ctis_management_dev database.");
  }
}

async function readHidden(prompt: string): Promise<string> {
  if (!stdin.isTTY || !stdout.isTTY) {
    throw new OperatorInputError("Bootstrap requires an interactive terminal.");
  }

  stdout.write(prompt);
  stdin.setRawMode(true);
  stdin.resume();

  return new Promise<string>((resolve, reject) => {
    const bytes: number[] = [];

    const cleanup = () => {
      stdin.off("data", onData);
      stdin.setRawMode(false);
      stdout.write("\n");
    };

    const onData = (chunk: Buffer) => {
      for (const byte of chunk) {
        if (byte === 3 || byte === 4) {
          cleanup();
          reject(new OperatorInputError("Password entry cancelled."));
          return;
        }
        if (byte === 10 || byte === 13) {
          cleanup();
          resolve(Buffer.from(bytes).toString("utf8"));
          return;
        }
        if (byte === 8 || byte === 127) {
          if (bytes.length > 0) {
            bytes.pop();
            while (bytes.length > 0 && (bytes[bytes.length - 1] & 0xc0) === 0x80) {
              bytes.pop();
            }
          }
          continue;
        }
        if (byte >= 32 && byte !== 127) {
          bytes.push(byte);
        }
      }
    };

    stdin.on("data", onData);
  });
}

async function main(): Promise<void> {
  loadEnvConfig(process.cwd());
  diagnosticStage = "validate_local_database_target";
  assertLocalDevelopmentTarget();

  diagnosticStage = "load_database_client";
  const [{ bootstrapAdministrator }, { prisma }] = await Promise.all([
    import("@/modules/auth/bootstrap"),
    import("@/lib/prisma"),
  ]);

  diagnosticStage = "collect_operator_input";
  const terminal = createInterface({ input: stdin, output: stdout });
  let email: string;
  let fullName: string;
  try {
    email = await terminal.question("Administrator email: ");
    fullName = await terminal.question("Administrator full name: ");
    const confirmation = await terminal.question(
      `This creates a local system-administrator account in ${allowedDatabase} without business permissions. Type BOOTSTRAP to continue: `,
    );
    if (confirmation !== "BOOTSTRAP") {
      throw new OperatorInputError("Bootstrap cancelled; no account was created.");
    }
  } finally {
    terminal.close();
  }

  diagnosticStage = "collect_hidden_password";
  const password = await readHidden("Administrator password (input hidden): ");
  const confirmation = await readHidden("Confirm password (input hidden): ");
  const passwordBytes = Buffer.from(password);
  const confirmationBytes = Buffer.from(confirmation);
  if (
    passwordBytes.length !== confirmationBytes.length ||
    !timingSafeEqual(passwordBytes, confirmationBytes)
  ) {
    throw new OperatorInputError("Passwords do not match.");
  }

  diagnosticStage = "connect_database";
  try {
    await prisma.$connect();
    diagnosticStage = "verify_database_target";
    const [database] = await prisma.$queryRaw<Array<{ databaseName: string }>>`
      SELECT current_database() AS "databaseName"
    `;
    if (database?.databaseName !== allowedDatabase) {
      throw new Error("Connected database is not the local development database.");
    }

    diagnosticStage = "bootstrap_transaction";
    const result = await bootstrapAdministrator({ email, fullName, password });
    stdout.write(
      result === "created"
        ? "System administrator created. No business permissions were assigned.\n"
        : "That account already exists; no changes were made.\n",
    );
  } finally {
  try {
    await prisma.$disconnect();
  } catch {
    console.error(
      JSON.stringify({
        event: "administrator_bootstrap_cleanup_failed",
        stage: "disconnect_database",
      }),
    );
  }
}
}

main().catch((error: unknown) => {
  if (error instanceof AdministratorBootstrapError) {
    console.error(
      JSON.stringify({
        event: "administrator_bootstrap_failed",
        stage: error.stage,
        internal_code: error.internalCode,
        ...(error.prismaCode ? { prisma_code: error.prismaCode } : {}),
      }),
    );
  } else if (error instanceof OperatorInputError) {
    console.error(error.message);
  } else {
    const errorName = error instanceof Error ? error.name : "UnknownError";
    const prismaCode =
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      typeof error.code === "string" &&
      /^P\d{4}$/.test(error.code)
        ? error.code
        : undefined;
    console.error(
      JSON.stringify({
        event: "administrator_bootstrap_failed",
        stage: diagnosticStage,
        internal_code: errorName,
        ...(prismaCode ? { prisma_code: prismaCode } : {}),
      }),
    );
  }
  process.exitCode = 1;
});
