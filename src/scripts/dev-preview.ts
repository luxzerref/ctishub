import { spawn } from "node:child_process";
import { resolve } from "node:path";

import nextEnv from "@next/env";

const demoDatabase = "ctis_management_demo";
const developmentDatabase = "ctis_management_dev";
const previewUrl = "https://10.12.10.76";
const allowedHosts = new Set(["localhost", "127.0.0.1", "::1"]);

function configurePreviewEnvironment(): void {
  if (process.env.NODE_ENV === "production" || process.env.NODE_ENV === "test") {
    throw new Error("The demo preview launcher is available only in a local development environment.");
  }

  const configuredUrl = process.env.DATABASE_URL;
  if (!configuredUrl) {
    throw new Error("DATABASE_URL must be configured for local development.");
  }

  let databaseUrl: URL;
  try {
    databaseUrl = new URL(configuredUrl);
  } catch {
    throw new Error("DATABASE_URL must be a valid PostgreSQL URL.");
  }

  const configuredDatabase = decodeURIComponent(databaseUrl.pathname.replace(/^\/+/, ""));
  if (
    !["postgres:", "postgresql:"].includes(databaseUrl.protocol) ||
    !allowedHosts.has(databaseUrl.hostname) ||
    configuredDatabase !== developmentDatabase
  ) {
    throw new Error("Preview launcher requires the local development connection as its source.");
  }

  databaseUrl.pathname = `/${demoDatabase}`;
  process.env.DATABASE_URL = databaseUrl.toString();
  process.env.NEXTAUTH_URL = previewUrl;
}

nextEnv.loadEnvConfig(process.cwd());

try {
  configurePreviewEnvironment();
} catch (error) {
  console.error(error instanceof Error ? error.message : "Preview environment validation failed.");
  process.exitCode = 1;
}

if (process.exitCode !== 1) {
  const nextCli = resolve(process.cwd(), "node_modules/next/dist/bin/next");
  const server = spawn(
    process.execPath,
    [nextCli, "dev", "--hostname", "127.0.0.1", "--port", "3001"],
    { env: process.env, stdio: "inherit" },
  );

  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, () => server.kill(signal));
  }

  server.on("error", (error) => {
    console.error(`Could not start Next.js preview (${error.name}).`);
    process.exitCode = 1;
  });
  server.on("exit", (code, signal) => {
    process.exitCode = code ?? (signal ? 1 : 0);
  });
}
