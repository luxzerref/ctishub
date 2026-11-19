import { timingSafeEqual } from "node:crypto";
import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";

import nextEnv from "@next/env";

import {
  assertQaOperatorEnvironment,
  grantQaAdminPermissions,
  qaAdminDatabase,
  qaAdminRoleCode,
  verifyQaDatabaseIdentity,
} from "@/modules/admin/qa-operator";

async function readHidden(prompt: string): Promise<string> {
  if (!stdin.isTTY || !stdout.isTTY) throw new Error("An interactive terminal is required.");
  stdout.write(prompt);
  stdin.setRawMode(true);
  stdin.resume();

  return new Promise((resolve, reject) => {
    const bytes: number[] = [];
    const cleanup = () => {
      stdin.off("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write("\n");
    };
    const onData = (chunk: Buffer) => {
      for (const byte of chunk) {
        if (byte === 3 || byte === 4) {
          cleanup();
          reject(new Error("Password entry cancelled."));
          return;
        }
        if (byte === 10 || byte === 13) {
          cleanup();
          resolve(Buffer.from(bytes).toString("utf8"));
          return;
        }
        if (byte === 8 || byte === 127) {
          if (bytes.length) {
            bytes.pop();
            while (bytes.length && (bytes[bytes.length - 1] & 0xc0) === 0x80) bytes.pop();
          }
          continue;
        }
        if (byte >= 32 && byte !== 127) bytes.push(byte);
      }
    };
    stdin.on("data", onData);
  });
}

async function main(): Promise<void> {
  // Loading production QA environment does not authorize production database
  // writes: the explicit target check below must succeed independently.
  nextEnv.loadEnvConfig(process.cwd(), false);
  assertQaOperatorEnvironment(process.env);
  if (!stdin.isTTY || !stdout.isTTY) throw new Error("QA setup requires an interactive local terminal.");

  const { prisma } = await import("@/lib/prisma");
  const { bootstrapAdministrator } = await import("@/modules/auth/bootstrap");

  await prisma.$connect();
  try {
    await verifyQaDatabaseIdentity(prisma);
    const terminal = createInterface({ input: stdin, output: stdout });
    let email: string;
    let fullName: string;
    let reference: string;
    let confirmed: string;
    try {
      stdout.write("\nJUSTCTIS HUB - isolated administrator QA onboarding\n");
      stdout.write(`Database: ${qaAdminDatabase}\nDB user: ctis_app_qa\n`);
      stdout.write("Only the five administration permissions will be granted.\n");
      email = (await terminal.question("QA administrator email: ")).trim().toLowerCase();
      fullName = (await terminal.question("QA administrator display name: ")).trim();
      reference = (await terminal.question("QA audit reference / ticket: ")).trim();

      if (!email || !email.includes("@") || email.length > 320 || /\s/.test(email)) {
        throw new Error("Valid QA administrator email is required.");
      }
      if (!fullName || fullName.length > 160) throw new Error("Valid administrator name is required.");
      if (!reference || reference.length > 120) throw new Error("Valid audit reference is required.");

      const existingUsers = await prisma.user.findMany({
        take: 2,
        select: {
          email: true, isActive: true,
          roles: { select: { role: { select: { code: true } } } },
        },
      });
      if (
        existingUsers.length > 1 ||
        (existingUsers.length === 1 && (
          existingUsers[0].email !== email ||
          !existingUsers[0].isActive ||
          existingUsers[0].roles.length !== 1 ||
          existingUsers[0].roles[0].role.code !== qaAdminRoleCode
        ))
      ) {
        throw new Error("STOP: QA contains other accounts. Review before changing permissions.");
      }

      stdout.write(
        existingUsers.length
          ? "Existing QA administrator verified; only missing admin permissions will be added.\n"
          : "An isolated QA administrator account will be created with a new password.\n",
      );
      confirmed = await terminal.question(
        `Type "SETUP ${qaAdminDatabase}" to authorize these QA-only changes: `,
      );
      if (confirmed !== `SETUP ${qaAdminDatabase}`) {
        stdout.write("Cancelled. No database changes.\n");
        return;
      }
      if (!existingUsers.length) {
        // The readline interface must be closed before accepting raw hidden input.
        terminal.close();
        const password = await readHidden("New QA administrator password (hidden, min 12): ");
        const check = await readHidden("Confirm QA administrator password (hidden): ");
        const a = Buffer.from(password);
        const b = Buffer.from(check);
        if (a.length !== b.length || !timingSafeEqual(a, b)) throw new Error("Passwords do not match.");
        if (password.length < 12 || password.length > 1024) throw new Error("Password must be 12-1024 characters.");
        const result = await bootstrapAdministrator({ email, fullName, password }, prisma);
        if (result !== "created") {
          throw new Error("Administrator creation was not confirmed; no permission grant attempted.");
        }
        stdout.write("QA administrator account created.\n");
      }
    } finally {
      terminal.close();
    }

    await verifyQaDatabaseIdentity(prisma);
    const added = await grantQaAdminPermissions(prisma, email, reference);
    stdout.write(`QA administration permissions ready (${added} newly assigned).\n`);
    stdout.write("Only the QA database was modified. Do not share the administrator password.\n");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "QA administrator setup failed.");
  process.exitCode = 1;
});
