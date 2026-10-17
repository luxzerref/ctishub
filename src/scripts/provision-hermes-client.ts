import { createHash, randomBytes, randomUUID } from "node:crypto";
import { chmod, lstat, mkdir, open, readFile, rename, unlink } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

import nextEnv from "@next/env";

const developmentDatabase = "ctis_management_dev";
const demoDatabase = "ctis_management_demo";
const localHosts = new Set(["localhost", "127.0.0.1", "::1"]);
const clientId = "ctis-hermes-telegram-v02";
const assertionIssuer = "hermes-telegram-bridge-v02";
const gatewayAudience = "ctis-hermes-gateway-v02";
const requiredScopes = [
  "dashboard:read",
  "stakeholders:read",
  "activities:read",
  "vm-assets:read",
  "integrations:hermes:link",
] as const;
const configDirectory = join(homedir(), ".config", "ctis-hermes-v02");
const credentialPath = join(configDirectory, "credentials.json");
const environmentPath = join(configDirectory, "ctis-hermes-v02.env");
const hermesTransferPath = join(configDirectory, "hermes-client-transfer.json");

type CredentialFile = {
  client_id: string;
  client_secret: string;
  assertion_issuer: string;
  audience: string;
  proxy_attestation_secret: string;
};

function parseArguments(
  args: string[],
): { mode: "verify" | "status" | "provision" | "revoke"; rotate: boolean } {
  const [command, ...options] = args;
  if (!["--verify-demo", "--status-demo", "--provision-demo", "--revoke-demo"].includes(command ?? "")) {
    throw new Error("Use --verify-demo, --status-demo, --provision-demo, or --revoke-demo.");
  }
  if (options.some((option) => option !== "--rotate")) {
    throw new Error("The only supported option is --rotate.");
  }
  if (options.includes("--rotate") && command !== "--provision-demo") {
    throw new Error("--rotate is valid only with --provision-demo.");
  }
  const mode =
    command === "--verify-demo"
      ? "verify"
      : command === "--status-demo"
        ? "status"
        : command === "--revoke-demo"
          ? "revoke"
          : "provision";
  return {
    mode,
    rotate: options.includes("--rotate"),
  };
}

function newSecret(): string {
  return randomBytes(32).toString("base64url");
}

function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function configureDemoDatabase(): void {
  if (process.env.NODE_ENV === "production" || process.env.NODE_ENV === "test") {
    throw new Error("Hermes provisioning is available only in a local operator terminal.");
  }
  const configuredUrl = process.env.DATABASE_URL;
  if (!configuredUrl) throw new Error("DATABASE_URL must be configured for local development.");
  let databaseUrl: URL;
  try {
    databaseUrl = new URL(configuredUrl);
  } catch {
    throw new Error("DATABASE_URL must be a valid PostgreSQL URL.");
  }
  const configuredDatabase = decodeURIComponent(databaseUrl.pathname.replace(/^\/+/, ""));
  if (
    !["postgres:", "postgresql:"].includes(databaseUrl.protocol) ||
    !localHosts.has(databaseUrl.hostname) ||
    configuredDatabase !== developmentDatabase
  ) {
    throw new Error("Provisioning requires the local ctis_management_dev source connection.");
  }
  databaseUrl.pathname = `/${demoDatabase}`;
  process.env.DATABASE_URL = databaseUrl.toString();
}

async function ensurePrivateDirectory(): Promise<void> {
  await mkdir(configDirectory, { recursive: true, mode: 0o700 });
  const info = await lstat(configDirectory);
  if (!info.isDirectory() || info.isSymbolicLink() || info.uid !== process.getuid?.()) {
    throw new Error("The local Hermes configuration path is not a private directory owned by this user.");
  }
  await chmod(configDirectory, 0o700);
}

async function readExistingCredentials(): Promise<CredentialFile | null> {
  try {
    const info = await lstat(credentialPath);
    if (
      !info.isFile() ||
      info.isSymbolicLink() ||
      (info.mode & 0o077) !== 0 ||
      info.uid !== process.getuid?.()
    ) {
      throw new Error("The local Hermes credential file must be a regular 0600 file.");
    }
    const parsed = JSON.parse(await readFile(credentialPath, "utf8")) as Partial<CredentialFile>;
    if (
      parsed.client_id !== clientId ||
      typeof parsed.client_secret !== "string" ||
      typeof parsed.proxy_attestation_secret !== "string" ||
      parsed.assertion_issuer !== assertionIssuer ||
      parsed.audience !== gatewayAudience
    ) {
      throw new Error("The local Hermes credential file does not match the expected v0.2 client.");
    }
    return parsed as CredentialFile;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

async function writePrivateFile(path: string, content: string): Promise<void> {
  const temporaryPath = `${path}.${randomUUID()}.tmp`;
  const file = await open(temporaryPath, "wx", 0o600);
  try {
    await file.writeFile(content, { encoding: "utf8" });
    await file.sync();
  } finally {
    await file.close();
  }
  await chmod(temporaryPath, 0o600);
  await rename(temporaryPath, path);
}

async function verifyDemoDatabase(prisma: typeof import("@/lib/prisma").prisma) {
  const [result] = await prisma.$queryRaw<
    Array<{ database_name: string; integration_tables: Array<string | null> }>
  >`
    SELECT current_database() AS database_name,
      ARRAY[
        to_regclass('public.integration_clients')::text,
        to_regclass('public.telegram_identity_links')::text,
        to_regclass('public.integration_link_challenges')::text,
        to_regclass('public.integration_assertion_replays')::text
      ] AS integration_tables
  `;
  if (result?.database_name !== "ctis_management_demo") {
    throw new Error("Database verification failed: the active database is not ctis_management_demo.");
  }
  if (result.integration_tables.some((table) => table === null)) {
    throw new Error("Database verification failed: the Hermes foundation migration is incomplete.");
  }
  return result.database_name;
}

function originForEnvironment(): string {
  const origin = process.env.CTIS_PUBLIC_ORIGIN || "https://10.12.10.76";
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    throw new Error("CTIS_PUBLIC_ORIGIN must be a valid HTTPS origin.");
  }
  if (parsed.protocol !== "https:" || parsed.origin !== origin || parsed.pathname !== "/") {
    throw new Error("CTIS_PUBLIC_ORIGIN must be an HTTPS origin without a path.");
  }
  return origin;
}

async function writeEnvironmentFile(credential: CredentialFile, publicOrigin: string): Promise<void> {
  const lines = [
    `CTIS_PUBLIC_ORIGIN=${publicOrigin}`,
    `HERMES_CLIENT_ID=${clientId}`,
    `HERMES_GATEWAY_AUDIENCE=${gatewayAudience}`,
    "HERMES_TRANSPORT_MODE=https",
    "HERMES_TRUSTED_PROXY_TLS_TERMINATION=true",
    `HERMES_TRUSTED_PROXY_ATTESTATION_SECRET=${credential.proxy_attestation_secret}`,
    "HERMES_TELEGRAM_ASSERTION_PUBLIC_KEY=",
    "HERMES_INTEGRATION_ENABLED=false",
    "HERMES_SEC_POLICY_APPROVED=false",
    "HERMES_INT_APPROVAL_RECEIVED=false",
    "HERMES_BRIDGE_PROVENANCE_VERIFIED=false",
    "",
  ];
  await writePrivateFile(environmentPath, lines.join("\n"));
}

async function main(): Promise<void> {
  const options = parseArguments(process.argv.slice(2));
  nextEnv.loadEnvConfig(process.cwd());
  configureDemoDatabase();
  const { prisma } = await import("@/lib/prisma");
  try {
    const databaseName = await verifyDemoDatabase(prisma);
    process.stdout.write(`Verified database: ${databaseName}\n`);
    if (options.mode === "verify") return;

    if (options.mode === "status") {
      const current = await prisma.integrationClient.findUnique({
        where: { clientId },
        select: { isActive: true, secretHash: true, assertionIssuer: true, scopes: true },
      });
      const credentials = await readExistingCredentials();
      const exactScopes =
        current?.scopes.length === requiredScopes.length &&
        requiredScopes.every((scope) => current.scopes.includes(scope));
      const hashMatches = credentials ? current?.secretHash === sha256(credentials.client_secret) : false;
      process.stdout.write(`Client provisioned: ${Boolean(current)}\n`);
      process.stdout.write(`Client active: ${current?.isActive ?? false}\n`);
      process.stdout.write(`Assertion issuer matches: ${current?.assertionIssuer === assertionIssuer}\n`);
      process.stdout.write(`Exact read/link scopes: ${Boolean(exactScopes)}\n`);
      process.stdout.write(`Protected local secret matches database hash: ${Boolean(hashMatches)}\n`);
      if (!current || current.isActive || !exactScopes || !hashMatches || current.assertionIssuer !== assertionIssuer) {
        process.exitCode = 1;
      }
      return;
    }

    if (options.mode === "revoke") {
      const result = await prisma.integrationClient.updateMany({
        where: { clientId },
        data: { isActive: false },
      });
      try {
        const transferInfo = await lstat(hermesTransferPath);
        if (!transferInfo.isFile() || transferInfo.isSymbolicLink()) {
          throw new Error("The local Hermes transfer file is not a regular file.");
        }
        await unlink(hermesTransferPath);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      }
      process.stdout.write(`Client revoked (inactive). Matching clients: ${result.count}\n`);
      return;
    }

    const publicOrigin = originForEnvironment();
    await ensurePrivateDirectory();
    const existing = await readExistingCredentials();
    const databaseClient = await prisma.integrationClient.findUnique({
      where: { clientId },
      select: { id: true },
    });
    if (databaseClient && !existing && !options.rotate) {
      throw new Error("Client exists without local secret material; use --rotate to issue a new inactive credential.");
    }
    if (existing && options.rotate) {
      const credentials: CredentialFile = {
        client_id: clientId,
        client_secret: newSecret(),
        assertion_issuer: assertionIssuer,
        audience: gatewayAudience,
        proxy_attestation_secret: existing.proxy_attestation_secret,
      };
      await writePrivateFile(credentialPath, `${JSON.stringify(credentials, null, 2)}\n`);
      await writeEnvironmentFile(credentials, publicOrigin);
    } else if (!existing) {
      const credentials: CredentialFile = {
        client_id: clientId,
        client_secret: newSecret(),
        assertion_issuer: assertionIssuer,
        audience: gatewayAudience,
        proxy_attestation_secret: newSecret(),
      };
      await writePrivateFile(credentialPath, `${JSON.stringify(credentials, null, 2)}\n`);
      await writeEnvironmentFile(credentials, publicOrigin);
    }

    const credentials = await readExistingCredentials();
    if (!credentials) throw new Error("Local credential material could not be verified.");
    await prisma.integrationClient.upsert({
      where: { clientId },
      create: {
        id: randomUUID(),
        clientId,
        secretHash: sha256(credentials.client_secret),
        assertionIssuer,
        scopes: [...requiredScopes],
        isActive: false,
      },
      update: {
        secretHash: sha256(credentials.client_secret),
        assertionIssuer,
        scopes: [...requiredScopes],
        isActive: false,
      },
    });
    await writeEnvironmentFile(credentials, publicOrigin);
    const transferFile = {
      client_id: credentials.client_id,
      client_secret: credentials.client_secret,
      assertion_issuer: credentials.assertion_issuer,
      audience: credentials.audience,
    };
    await writePrivateFile(hermesTransferPath, `${JSON.stringify(transferFile)}\n`);
    process.stdout.write(`Provisioned ${clientId} as INACTIVE with read-only and account-link scopes.\n`);
    process.stdout.write(`Protected local credentials: ${credentialPath}\n`);
    process.stdout.write(`Protected environment template: ${environmentPath}\n`);
    process.stdout.write(`Protected one-time transfer file: ${hermesTransferPath}\n`);
    process.stdout.write("Activation and approval flags remain disabled.\n");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? error.message : "Hermes client provisioning failed."}\n`,
  );
  process.exitCode = 1;
});
