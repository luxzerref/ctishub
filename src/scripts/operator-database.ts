const developmentDatabase = "ctis_management_dev";
const demoDatabase = "ctis_management_demo";
const allowedHosts = new Set(["localhost", "127.0.0.1", "::1"]);

export function configureLocalOperatorDatabase(): string {
  if (process.env.NODE_ENV === "production" || process.env.NODE_ENV === "test") {
    throw new Error("Operator database tools are available only in a local development terminal.");
  }

  const target = process.env.CTIS_OPERATOR_DATABASE_TARGET || developmentDatabase;
  if (target !== developmentDatabase && target !== demoDatabase) {
    throw new Error("Operator database target must be the local development or demo database.");
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL must be configured for local development.");
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(databaseUrl);
  } catch {
    throw new Error("DATABASE_URL must be a valid PostgreSQL URL.");
  }

  const sourceDatabase = decodeURIComponent(parsedUrl.pathname.replace(/^\/+/, ""));
  if (
    !["postgres:", "postgresql:"].includes(parsedUrl.protocol) ||
    !allowedHosts.has(parsedUrl.hostname) ||
    sourceDatabase !== developmentDatabase
  ) {
    throw new Error("Operator tools require the configured local ctis_management_dev connection.");
  }

  parsedUrl.pathname = `/${target}`;
  process.env.DATABASE_URL = parsedUrl.toString();
  return target;
}
