import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import {
  getStakeholderById,
  listStakeholders,
  parseStakeholderListQuery,
} from "@/modules/stakeholders/read";

const namespace = `ctis_read_${randomUUID().replaceAll("-", "")}`;
let connected = false;
let databaseVerified = false;
let sectorId = "";
const stakeholderIds: string[] = [];

describe("Stakeholder read queries", () => {
  beforeAll(async () => {
    const testDatabaseUrl = process.env.CTIS_TEST_DATABASE_URL;
    if (!testDatabaseUrl) {
      throw new Error("CTIS_TEST_DATABASE_URL is required for database integration tests.");
    }
    const configuredDatabase = decodeURIComponent(new URL(testDatabaseUrl).pathname.replace(/^\/+/, ""));
    if (configuredDatabase !== "ctis_management_test") {
      throw new Error("Integration tests may only use the ctis_management_test database.");
    }

    await prisma.$connect();
    connected = true;
    const [database] = await prisma.$queryRaw<Array<{ databaseName: string }>>`
      SELECT current_database() AS "databaseName"
    `;
    if (database?.databaseName !== "ctis_management_test") {
      throw new Error("Connected database must be ctis_management_test.");
    }
    databaseVerified = true;

    const sector = await prisma.sector.create({
      data: { code: `${namespace}_sector`, name: "Synthetic Read Test Sector" },
      select: { id: true },
    });
    sectorId = sector.id;

    for (const [index, suffix] of ["zulu", "alpha", "mike"].entries()) {
      const stakeholder = await prisma.stakeholder.create({
        data: {
          code: `${namespace}_${suffix}`,
          name: `${namespace} ${suffix}`,
          sectorId,
          status: ["active", "expired", "in_progress"][index]!,
          implementedAt: suffix === "zulu" ? new Date("2026-01-01T00:00:00Z") : suffix === "alpha" ? new Date("2024-12-30T00:00:00Z") : null,
          ...(suffix === "zulu" ? { picName: `${namespace} Synthetic PIC` } : {}),
        },
        select: { id: true },
      });
      stakeholderIds.push(stakeholder.id);
    }

    await prisma.stakeholderNda.create({
      data: {
        stakeholderId: stakeholderIds[0]!,
        ndaNumber: `${namespace}_NDA`,
        effectiveAt: new Date("2025-01-01T00:00:00.000Z"),
        expiresAt: new Date("2099-01-01T00:00:00.000Z"),
      },
    });
    await prisma.stakeholderIpAsset.create({
      data: {
        stakeholderId: stakeholderIds[0]!,
        ipCidr: "192.0.2.140/32",
        domainName: `service-${namespace}.example.com`,
        label: "Synthetic integration asset",
      },
    });

    const unassigned = await prisma.stakeholder.create({
      data: { code: `${namespace}_unassigned`, name: `${namespace} unassigned` },
      select: { id: true },
    });
    stakeholderIds.push(unassigned.id);
  });

  afterAll(async () => {
    if (connected) {
      try {
        if (databaseVerified) {
          if (stakeholderIds.length) {
            await prisma.stakeholder.deleteMany({ where: { id: { in: stakeholderIds } } });
          }
          if (sectorId) {
            await prisma.sector.deleteMany({ where: { id: sectorId } });
          }
        }
      } finally {
        await prisma.$disconnect();
      }
    }
  });

  it("searches, filters by nullable sector, sorts, and paginates server-side", async () => {
    const result = await listStakeholders(
      parseStakeholderListQuery(
        new URLSearchParams(`search=${namespace}&sector_id=${sectorId}&sort=name&order=asc&page_size=2`),
      ),
      { nda: false, ip: false },
    );
    expect(result.meta).toEqual({ page: 1, page_size: 2, total: 3 });
    expect(result.data.map(({ name }) => name)).toEqual([`${namespace} alpha`, `${namespace} mike`]);
    expect(result.data.every(({ sector_id }) => sector_id === sectorId)).toBe(true);
    expect(result.data[0]).not.toHaveProperty("notes");
    expect(result.data[0]).not.toHaveProperty("email");
    expect(result.data[0]).not.toHaveProperty("phone");

    const nextPage = await listStakeholders(
      parseStakeholderListQuery(
        new URLSearchParams(
          `search=${namespace}&sector_id=${sectorId}&sort=name&order=asc&page=2&page_size=2`,
        ),
      ),
      { nda: false, ip: false },
    );
    expect(nextPage.meta.total).toBe(3);
    expect(nextPage.data.map(({ name }) => name)).toEqual([`${namespace} zulu`]);
  });

  it("sorts implementation dates globally before pagination and leaves missing dates last in both directions", async () => {
    for (const order of ["asc", "desc"]) {
      const query = `search=${namespace}&sort=implemented_at&order=${order}&page_size=2`;
      const first = await listStakeholders(parseStakeholderListQuery(new URLSearchParams(query)), { nda: false, ip: false });
      const second = await listStakeholders(parseStakeholderListQuery(new URLSearchParams(query + "&page=2")), { nda: false, ip: false });
      expect(first.data.map(item => item.id)).toEqual(order === "desc" ? [stakeholderIds[0], stakeholderIds[1]] : [stakeholderIds[1], stakeholderIds[0]]);
      expect(second.data.map(item => item.id)).toEqual([stakeholderIds[2], stakeholderIds[3]]);
      expect(second.data.every(item => item.implemented_at === null)).toBe(true);
      expect(first.meta.total).toBe(4);
    }
  });

  it("returns opaque CUIDs and allows stakeholders without a sector", async () => {
    const detail = await getStakeholderById(stakeholderIds[3] ?? "");
    expect(detail).toMatchObject({
      id: stakeholderIds[3],
      stakeholder_code: `${namespace}_unassigned`,
      sector_id: null,
      sector: null,
    });
    expect(detail?.id).not.toMatch(/^[0-9a-f]{8}-[0-9a-f-]{27}$/i);
  });

  it("returns a true empty result for a search with no matching records", async () => {
    const result = await listStakeholders(
      parseStakeholderListQuery(
        new URLSearchParams(`search=${namespace}_no_match&page=1&page_size=20`),
      ),
      { nda: false, ip: false },
    );
    expect(result).toMatchObject({
      data: [],
      meta: { page: 1, page_size: 20, total: 0 },
      summary: { total: 0 },
      access: { nda: false, ip: false },
    });
  });

  it("searches PIC and domain fields and filters status and NDA metadata", async () => {
    const byPic = await listStakeholders(
      parseStakeholderListQuery(new URLSearchParams(`search=${namespace}%20Synthetic%20PIC`)),
      { nda: true, ip: true },
    );
    expect(byPic.data.map(({ id }) => id)).toEqual([stakeholderIds[0]]);
    expect(byPic.data[0]?.whitelist_asset_count).toBe(1);

    const byDomain = await listStakeholders(
      parseStakeholderListQuery(new URLSearchParams(`search=service-${namespace}.example.com`)),
      { nda: true, ip: true },
    );
    expect(byDomain.data.map(({ id }) => id)).toEqual([stakeholderIds[0]]);

    const domainWithoutPermission = await listStakeholders(
      parseStakeholderListQuery(new URLSearchParams(`search=service-${namespace}.example.com`)),
      { nda: false, ip: false },
    );
    expect(domainWithoutPermission.data).toEqual([]);

    const byStatus = await listStakeholders(
      parseStakeholderListQuery(new URLSearchParams(`search=${namespace}&stakeholder_status=expired`)),
      { nda: false, ip: false },
    );
    expect(byStatus.data.map(({ id }) => id)).toEqual([stakeholderIds[1]]);
    expect(byStatus.summary.status_counts).toMatchObject({ active: 2, expired: 1, in_progress: 1 });

    const byNda = await listStakeholders(
      parseStakeholderListQuery(new URLSearchParams(`search=${namespace}&nda_status=active`)),
      { nda: true, ip: false },
    );
    expect(byNda.data.map(({ id }) => id)).toEqual([stakeholderIds[0]]);
  });
});
