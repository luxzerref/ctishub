import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";

import nextEnv from "@next/env";

import {
  assertQaOperatorEnvironment,
  qaAdminDatabase,
  verifyQaDatabaseIdentity,
} from "@/modules/admin/qa-operator";
import { supportedPermissionCatalog } from "@/modules/auth/permission-catalog";
import { enableQaAdministratorFullAccess } from "@/modules/admin/qa-full-admin-access";

const confirmationPhrase = "ENABLE FULL QA ADMIN ACCESS";

async function main(): Promise<void> {
  nextEnv.loadEnvConfig(process.cwd(), false);
  assertQaOperatorEnvironment(process.env);
  if (!stdin.isTTY || !stdout.isTTY) {
    throw new Error("An interactive QA operator terminal is required.");
  }
  const { prisma } = await import("@/lib/prisma");
  await prisma.$connect();
  try {
    await verifyQaDatabaseIdentity(prisma);
    const terminal = createInterface({ input: stdin, output: stdout });
    let email: string;
    let reference: string;
    try {
      stdout.write("\nJUSTCTIS HUB - isolated QA full administrator permissions\n");
      stdout.write("Database: " + qaAdminDatabase + "\n");
      stdout.write("Target role: system:administrator ONLY\n");
      stdout.write("Register and grant " + supportedPermissionCatalog.length + " supported permissions.\n");
      stdout.write("WARNING: Includes NDA, IP, VM credential management, imports and other sensitive modules.\n");
      stdout.write("Only synthetic QA data may be used. Never run against port 3001 / production.\n\n");
      email = (await terminal.question("QA administrator login email (for identity check): ")).trim();
      reference = (await terminal.question("QA audit reference / ticket: ")).trim();
      if (!email || !reference) throw new Error("Both administrator email and audit ticket are required.");
      const confirmation = await terminal.question(
        'Type "' + confirmationPhrase + '" to authorize QA full access: ',
      );
      if (confirmation !== confirmationPhrase) {
        stdout.write("Cancelled. No changes.\n");
        return;
      }
    } finally {
      terminal.close();
    }

    await verifyQaDatabaseIdentity(prisma);
    const result = await enableQaAdministratorFullAccess(prisma, email, reference);
    stdout.write(
      "QA permission catalog: " + result.total +
      " supported, " + result.registered + " new records.\n" +
      "System Administrator: " + result.granted + " new role grants.\n",
    );
    stdout.write(
      result.granted
        ? "Previous admin session has been invalidated; log in again at port 3002.\n"
        : "No new role grants; an existing valid session may continue.\n",
    );
    stdout.write("Refresh Administrasi > Role & Permission to see all catalog entries.\n");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "QA full admin permission setup failed.");
  process.exitCode = 1;
});
