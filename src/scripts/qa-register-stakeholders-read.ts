import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";

import nextEnv from "@next/env";

import {
  assertQaOperatorEnvironment,
  qaAdminDatabase,
  verifyQaDatabaseIdentity,
} from "@/modules/admin/qa-operator";
import {
  qaStakeholderReadPermission,
  registerQaStakeholderReadPermission,
} from "@/modules/admin/qa-stakeholder-permissions";

const confirmationPhrase = "REGISTER STAKEHOLDERS READ QA";

async function main(): Promise<void> {
  nextEnv.loadEnvConfig(process.cwd(), false);
  assertQaOperatorEnvironment(process.env);
  if (!stdin.isTTY || !stdout.isTTY) {
    throw new Error("QA permission registration requires an interactive operator terminal.");
  }

  const { prisma } = await import("@/lib/prisma");
  await prisma.$connect();
  try {
    await verifyQaDatabaseIdentity(prisma);

    const terminal = createInterface({ input: stdin, output: stdout });
    let operatorReference: string;
    try {
      stdout.write("\nJUSTCTIS HUB - QA-only permission catalog registration\n");
      stdout.write(`Database: ${qaAdminDatabase}\n`);
      stdout.write(`Permission: ${qaStakeholderReadPermission.code}\n`);
      stdout.write("Action: register catalog entry only; NO role grants and NO account changes.\n\n");
      operatorReference = (await terminal.question("Operator audit reference / ticket: ")).trim();
      if (!operatorReference || operatorReference.length > 120) {
        throw new Error("Operator audit reference must contain 1 to 120 characters.");
      }
      const confirmed = await terminal.question(`Type "${confirmationPhrase}" to continue: `);
      if (confirmed !== confirmationPhrase) {
        stdout.write("Cancelled. No changes.\n");
        return;
      }
    } finally {
      terminal.close();
    }

    await verifyQaDatabaseIdentity(prisma);
    const outcome = await registerQaStakeholderReadPermission(prisma, operatorReference);
    stdout.write(
      outcome === "registered"
        ? "Registered stakeholders:read in QA permission catalog. No role grants created.\n"
        : "Permission already registered; no role grants created.\n",
    );
    stdout.write("Next: create a custom QA viewer role in Administrasi > Role & Permission.\n");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "QA permission registration failed.");
  process.exitCode = 1;
});
