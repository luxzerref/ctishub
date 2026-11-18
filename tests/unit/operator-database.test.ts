import { afterEach, describe, expect, it, vi } from "vitest";

import { configureLocalOperatorDatabase } from "@/scripts/operator-database";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("local operator database target", () => {
  it("keeps existing commands targeted at development by default", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("DATABASE_URL", "postgresql://app@127.0.0.1:5432/ctis_management_dev");
    vi.stubEnv("CTIS_OPERATOR_DATABASE_TARGET", "");

    expect(configureLocalOperatorDatabase()).toBe("ctis_management_dev");
    expect(new URL(process.env.DATABASE_URL!).pathname).toBe("/ctis_management_dev");
  });

  it("selects only the explicitly requested local demo database", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("DATABASE_URL", "postgresql://app@127.0.0.1:5432/ctis_management_dev");
    vi.stubEnv("CTIS_OPERATOR_DATABASE_TARGET", "ctis_management_demo");

    expect(configureLocalOperatorDatabase()).toBe("ctis_management_demo");
    expect(new URL(process.env.DATABASE_URL!).pathname).toBe("/ctis_management_demo");
  });

  it.each([
    ["arbitrary target", "ctis_management_test", "postgresql://app@127.0.0.1:5432/ctis_management_dev", "development"],
    ["remote host", "ctis_management_demo", "postgresql://app@example.invalid:5432/ctis_management_dev", "development"],
    ["production environment", "ctis_management_demo", "postgresql://app@127.0.0.1:5432/ctis_management_dev", "production"],
    ["test environment", "ctis_management_demo", "postgresql://app@127.0.0.1:5432/ctis_management_dev", "test"],
  ])("rejects %s", (_case, target, url, nodeEnv) => {
    vi.stubEnv("NODE_ENV", nodeEnv);
    vi.stubEnv("DATABASE_URL", url);
    vi.stubEnv("CTIS_OPERATOR_DATABASE_TARGET", target);

    expect(() => configureLocalOperatorDatabase()).toThrow();
  });
});
