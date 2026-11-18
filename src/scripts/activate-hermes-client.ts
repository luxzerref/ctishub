import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import nextEnv from "@next/env";

const CLIENT_ID = "ctis-hermes-telegram-v02";
const ISSUER = "hermes-telegram-bridge-v02";
const SCOPES = [
  "dashboard:read",
  "stakeholders:read",
  "activities:read",
  "vm-assets:read",
  "integrations:hermes:link",
];

async function main() {
  const mode = process.argv[2];

  if (
    process.argv.length !== 3 ||
    !["--check-demo", "--activate-demo", "--deactivate-demo"].includes(mode)
  ) {
    throw new Error(
      "Use --check-demo, --activate-demo, or --deactivate-demo"
    );
  }

  if (
    process.env.NODE_ENV === "production" ||
    process.env.NODE_ENV === "test"
  ) {
    throw new Error("Operator-only script");
  }

  nextEnv.loadEnvConfig(process.cwd());

  const raw = process.env.DATABASE_URL;
  if (!raw) throw new Error("DATABASE_URL missing");

  const url = new URL(raw);
  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    !["localhost", "127.0.0.1", "::1"].includes(url.hostname) ||
    decodeURIComponent(url.pathname) !== "/ctis_management_dev"
  ) {
    throw new Error("Expected local CTIS development source connection");
  }

  url.pathname = "/ctis_management_demo";
  process.env.DATABASE_URL = url.toString();

  const { prisma } = await import("@/lib/prisma");

  try {
    const rows = await prisma.$queryRaw<
      Array<{ database_name: string }>
    >`SELECT current_database() AS database_name`;

    if (rows[0]?.database_name !== "ctis_management_demo") {
      throw new Error("Demo database verification failed");
    }

    const client = await prisma.integrationClient.findUnique({
      where: { clientId: CLIENT_ID },
    });

    if (!client) throw new Error("Hermes client not found");

    const credentialPath = join(
      homedir(),
      ".config",
      "ctis-hermes-v02",
      "credentials.json"
    );

    const credentials = JSON.parse(
      await readFile(credentialPath, "utf8")
    );

    const hash = createHash("sha256")
      .update(credentials.client_secret, "utf8")
      .digest("hex");

    const scopesMatch =
      client.scopes.length === SCOPES.length &&
      SCOPES.every((scope) => client.scopes.includes(scope));

    if (
      credentials.client_id !== CLIENT_ID ||
      credentials.assertion_issuer !== ISSUER ||
      credentials.audience !== "ctis-hermes-gateway-v02" ||
      client.assertionIssuer !== ISSUER ||
      client.secretHash !== hash ||
      !scopesMatch
    ) {
      throw new Error("Client identity, credentials, or scopes mismatch");
    }

    console.log("Database: ctis_management_demo");
    console.log("Client: verified");
    console.log("Issuer: verified");
    console.log("Secret hash: verified");
    console.log("Scopes: verified");
    console.log("Currently active:", client.isActive);

    if (mode === "--check-demo") {
      console.log("CHECK PASSED - no changes");
      return;
    }

    const targetActive = mode === "--activate-demo";

    if (client.isActive === targetActive) {
      console.log("Already in requested state - no changes");
      return;
    }

    const result = await prisma.integrationClient.updateMany({
      where: {
        id: client.id,
        clientId: CLIENT_ID,
        assertionIssuer: ISSUER,
        secretHash: hash,
        isActive: !targetActive,
      },
      data: { isActive: targetActive },
    });

    if (result.count !== 1) {
      throw new Error("Activation aborted: client state changed");
    }

    console.log(
      targetActive
        ? "CLIENT ACTIVATED - security gates remain unchanged"
        : "CLIENT DEACTIVATED"
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("FAILED:", error.message);
  process.exitCode = 1;
});
