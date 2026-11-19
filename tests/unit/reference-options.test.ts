import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/modules/auth/authorization", () => ({ requireServerPermission: vi.fn() }));

import { GET as listReferenceOptions } from "@/app/api/v1/reference-options/route";
import { GET as listAdminReferenceOptions } from "@/app/api/v1/admin/reference-options/route";
import { POST as createAdminReferenceOption } from "@/app/api/v1/admin/reference-options/route";
import { PATCH as updateAdminReferenceOption } from "@/app/api/v1/admin/reference-options/[id]/route";
import { requireServerPermission } from "@/modules/auth/authorization";
import {
  parseReferenceCategory, parseReferenceCreate, parseReferenceUpdate,
  referenceCodeIsSelectable, referencePermission,
} from "@/modules/admin/reference-options";

const migrationFile = fileURLToPath(
  new URL("../../prisma/migrations/20261119050000_reference_options_catalog/migration.sql", import.meta.url),
);

describe("JUSTCTIS reference catalog", () => {
  beforeEach(() => vi.resetAllMocks());

  it("seeds legacy compatible defaults without deleting operational data", () => {
    const migration = readFileSync(migrationFile, "utf8");
    expect(migration).toContain('CREATE TABLE "reference_options"');
    expect(migration).toContain("'organization_type','organization','Organisasi (umum)'");
    expect(migration).toContain("'activity_type','BIMTEK','Bimbingan Teknis'");
    expect(migration).toContain('ON CONFLICT ("category", "code") DO NOTHING');
    expect(migration).not.toMatch(/\b(DROP|TRUNCATE|DELETE|ALTER TABLE "stakeholders")\b/i);
  });

  it("allows only known editable categories", () => {
    expect(parseReferenceCategory("vm_hypervisor")).toBe("vm_hypervisor");
    expect(referencePermission("activity_type")).toBe("activities:read");
    expect(() => parseReferenceCategory("stakeholder_status")).toThrow("INVALID_REFERENCE_CATEGORY");
  });

  it("normalizes validated uppercase codes and rejects unsafe category data", () => {
    expect(parseReferenceCreate({
      category: "organization_type", code: "health_org", label: "Rumah Sakit",
    })).toMatchObject({ category: "organization_type", code: "HEALTH_ORG", is_active: true });
    expect(() => parseReferenceCreate({
      category: "organization_type", code: "DROP TABLE", label: "Bad",
    })).toThrow("INVALID_REFERENCE_CODE");
    expect(parseReferenceUpdate({ label: "Pembaruan" })).toEqual({ label: "Pembaruan" });
    expect(parseReferenceUpdate({ code: "health_org", expected_code: "HEALTH_ORG", confirm_code_change: true })).toEqual({ code: "HEALTH_ORG", expected_code: "HEALTH_ORG", confirm_code_change: true });
  });

  it("keeps historical values unchanged when retired, rejecting new retired selections", async () => {
    const queryRaw = vi.fn().mockResolvedValue([{ isActive: false }]);
    const fakeTransaction = { $queryRaw: queryRaw } as never;
    expect(await referenceCodeIsSelectable(fakeTransaction, "activity_type", "BIMTEK", "BIMTEK")).toBe(true);
    expect(await referenceCodeIsSelectable(fakeTransaction, "activity_type", "BIMTEK")).toBe(false);
    expect(queryRaw).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["public choices", () => listReferenceOptions(
      new Request("http://localhost/api/v1/reference-options?category=organization_type"),
    )],
    ["admin choices", () => listAdminReferenceOptions(
      new Request("http://localhost/api/v1/admin/reference-options?category=organization_type"),
    )],
    ["admin create", () => createAdminReferenceOption(
      new Request("http://localhost", { method: "POST", body: "{}" }),
    )],
    ["admin update", () => updateAdminReferenceOption(
      new Request("http://localhost", { method: "PATCH", body: "{}" }),
      { params: Promise.resolve({ id: "option-id" }) },
    )],
  ] as const)("denies unauthenticated %s request", async (_label, operation) => {
    vi.mocked(requireServerPermission).mockResolvedValue({ ok: false, status: 401 });
    const response = await operation();
    expect(response.status).toBe(401);
  });

  it("rejects malformed technical codes through admin PATCH", async () => {
    vi.mocked(requireServerPermission).mockResolvedValue({
      ok: true,
      actor: {
        id: "test-admin", email: "admin@example.invalid",
        fullName: "Admin", permissions: new Set(),
      },
    });
    const response = await updateAdminReferenceOption(
      new Request("http://localhost", {
        method: "PATCH",
        body: JSON.stringify({ code: "BAD CODE" }),
      }),
      { params: Promise.resolve({ id: "option-id" }) },
    );
    expect(response.status).toBe(400);
  });
});
