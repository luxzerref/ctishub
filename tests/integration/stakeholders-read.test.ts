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

    for (const suffix of ["zulu", "alpha", "mike"]) {
      const stakeholder = await prisma.stakeholder.create({
        data: {
          code: `${namespace}_${suffix}`,
          name: `${namespace} ${suffix}`,
          sectorId,
        },
        select: { id: true },
      });
      stakeholderIds.push(stakeholder.id);
    }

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
    );
    expect(nextPage.meta.total).toBe(3);
    expect(nextPage.data.map(({ name }) => name)).toEqual([`${namespace} zulu`]);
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
    );
    expect(result).toEqual({ data: [], meta: { page: 1, page_size: 20, total: 0 } });
  });
});
