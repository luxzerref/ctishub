import { createHash, randomBytes } from "node:crypto";
import { mkdir, open, lstat, unlink } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import nextEnv from "@next/env";

const CLIENT_ID = "ctis-hermes-group-v01";
const ISSUER = "hermes-telegram-group-v01";
const SCOPE = "integrations:hermes:group:access";

const DIRECTORY = join(
  homedir(),
  ".config",
  "ctis-hermes-group-v01",
);

const CREDENTIAL_FILE = join(DIRECTORY, "credentials.json");

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

async function main() {
  const mode = process.argv[2];

  if (
    process.argv.length !== 3 ||
    !["--check", "--provision-inactive"].includes(mode)
  ) {
    throw new Error(
      "Use --check or --provision-inactive",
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
    decodeURIComponent(url.pathname) !==
      "/ctis_management_dev"
  ) {
    throw new Error(
      "Expected local CTIS development source connection",
    );
  }

  url.pathname = "/ctis_management_demo";
  process.env.DATABASE_URL = url.toString();

  const { prisma } = await import("@/lib/prisma");

  try {
    const rows = await prisma.$queryRaw<
      Array<{ database_name: string }>
    >`SELECT current_database() AS database_name`;

    if (
      rows[0]?.database_name !== "ctis_management_demo"
    ) {
      throw new Error("Unexpected database");
    }

    const existing =
      await prisma.integrationClient.findUnique({
        where: { clientId: CLIENT_ID },
        select: {
          isActive: true,
          assertionIssuer: true,
          scopes: true,
        },
      });

    console.log("Database: verified");
    console.log("Group client exists:", Boolean(existing));

    if (existing) {
      console.log("Group client active:", existing.isActive);
      console.log(
        "Issuer matches:",
        existing.assertionIssuer === ISSUER,
      );
      console.log(
        "Exact group scope:",
        existing.scopes.length === 1 &&
          existing.scopes[0] === SCOPE,
      );
    }

    if (mode === "--check") {
      console.log("CHECK COMPLETE - no changes");
      return;
    }

    if (existing) {
      throw new Error(
        "Group client already exists; refusing overwrite",
      );
    }

    await mkdir(DIRECTORY, {
      recursive: true,
      mode: 0o700,
    });

    const directoryInfo = await lstat(DIRECTORY);
    if (
      !directoryInfo.isDirectory() ||
      (directoryInfo.mode & 0o077) !== 0
    ) {
      throw new Error("Credential directory is not private");
    }

    const secret = randomBytes(32).toString("base64url");
    const credentials = {
      client_id: CLIENT_ID,
      client_secret: secret,
      assertion_issuer: ISSUER,
    };

    const file = await open(CREDENTIAL_FILE, "wx", 0o600);

    try {
      await file.writeFile(
        JSON.stringify(credentials, null, 2) + "\n",
      );
    } finally {
      await file.close();
    }

    try {
      await prisma.integrationClient.create({
        data: {
          clientId: CLIENT_ID,
          secretHash: sha256(secret),
          assertionIssuer: ISSUER,
          scopes: [SCOPE],
          isActive: false,
        },
      });
    } catch (error) {
      await unlink(CREDENTIAL_FILE);
      throw error;
    }

    console.log("PASS: Group client provisioned INACTIVE");
    console.log("PASS: Dedicated group scope");
    console.log("PASS: Credentials stored privately");
    console.log("PASS: Existing DM client untouched");
    console.log("CRUD: NOT ACTIVATED");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(
    "FAILED:",
    error instanceof Error ? error.message : "Unknown error",
  );
  process.exitCode = 1;
});
