import { Prisma } from "@prisma/client";
import { newInternalIdentity } from "@/lib/internal-identity";
import { masterDataStyleData, parseMasterDataStyle, type MasterDataStyleWrite } from "@/modules/admin/master-data-style-input";

import { prisma } from "@/lib/prisma";
import { booleanField, identifier, optionalText, reject, requiredText } from "@/modules/admin/common";

export type SectorWrite = MasterDataStyleWrite & {
  code?: string; expected_code?: string; confirm_code_change?: boolean;
  name?: string; description?: string | null; is_active?: boolean;
};

export function parseSectorCreate(data: Record<string, unknown>): SectorWrite {
  const code = data.code === undefined ? undefined : requiredText(data.code, 64).toUpperCase();
  if (code !== undefined && !/^[A-Z][A-Z0-9_]{2,63}$/.test(code)) reject("INVALID_SECTOR_CODE");
  const name = requiredText(data.name, 160);
  return {
    ...parseMasterDataStyle(data),
    code,
    name,
    description: optionalText(data.description, 1000),
    is_active: data.is_active === undefined ? true : booleanField(data.is_active),
  };
}

export function parseSectorUpdate(data: Record<string, unknown>): SectorWrite {
  if (!Object.keys(data).length) reject("EMPTY_UPDATE");
  const result: SectorWrite = parseMasterDataStyle(data);
  if ("code" in data) {
    const code = requiredText(data.code, 64).toUpperCase();
    if (!/^[A-Z][A-Z0-9_]{2,63}$/.test(code)) reject("INVALID_SECTOR_CODE");
    result.code = code;
  }
  if ("expected_code" in data) result.expected_code = requiredText(data.expected_code, 64);
  if ("confirm_code_change" in data) result.confirm_code_change = booleanField(data.confirm_code_change);
  if ("name" in data) result.name = requiredText(data.name, 160);
  if ("description" in data) result.description = optionalText(data.description, 1000);
  if ("is_active" in data) result.is_active = booleanField(data.is_active);
  return result;
}

export async function listSectorsAdmin() {
  return prisma.sector.findMany({
    select: {
      id: true, code: true, name: true, description: true, isActive: true, importAlias: true, badgeTone: true,
      _count: { select: { stakeholders: true, subsectorOptions: true } },
    },
    orderBy: [{ name: "asc" }],
    take: 500,
  });
}

export async function createSectorAdmin(input: SectorWrite, actorId: string) {
  return prisma.$transaction(async (tx) => {
    const generatedId = input.code === undefined ? newInternalIdentity() : undefined;
    const code = input.code ?? generatedId!;
    const conflict = await tx.sector.findFirst({
      where: { OR: [{ code }, { name: { equals: input.name!, mode: "insensitive" } }] },
      select: { id: true },
    });
    if (conflict) reject("SECTOR_ALREADY_EXISTS", 409);
    const sector = await tx.sector.create({
      data: {
        ...(generatedId ? { id: generatedId } : {}), code, name: input.name!, description: input.description ?? null,
        isActive: input.is_active ?? true,
        ...masterDataStyleData(input),
      }, select: { id: true },
    });
    await tx.auditLog.create({
      data: { actorId, action: "administration.sector.created", entityType: "sector", entityId: sector.id,
        details: { code, name: input.name, ...masterDataStyleData(input) } },
    });
    return sector.id;
  });
}

export async function updateSectorAdmin(idInput: unknown, input: SectorWrite, actorId: string) {
  const id = identifier(idInput);
  return prisma.$transaction(async (tx) => {
    // A row lock serializes concurrent edits and deletion on this sector.
    const locked = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM sectors WHERE id = ${id} FOR UPDATE
    `;
    if (!locked.length) reject("SECTOR_NOT_FOUND", 404);
    const existing = await tx.sector.findUnique({ where: { id } });
    if (!existing) reject("SECTOR_NOT_FOUND", 404);

    const rename = input.code !== undefined && input.code !== existing.code;
    if (rename) {
      if (input.expected_code !== existing.code) reject("SECTOR_CODE_CHANGED", 409);
      if (!input.confirm_code_change) reject("CODE_CHANGE_CONFIRMATION_REQUIRED");
      const duplicate = await tx.sector.findUnique({ where: { code: input.code! }, select: { id: true } });
      if (duplicate && duplicate.id !== id) reject("SECTOR_CODE_EXISTS", 409);
    }
    if (input.name && input.name.toLowerCase() !== existing.name.toLowerCase()) {
      const conflict = await tx.sector.findFirst({
        where: { id: { not: id }, name: { equals: input.name, mode: "insensitive" } },
        select: { id: true },
      });
      if (conflict) reject("SECTOR_ALREADY_EXISTS", 409);
    }
    const updated = await tx.sector.update({
      where: { id }, data: {
        ...masterDataStyleData(input),
        ...(rename ? { code: input.code } : {}),
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.is_active !== undefined ? { isActive: input.is_active } : {}),
      }, select: { id: true },
    });
    await tx.auditLog.create({
      data: { actorId, action: rename ? "administration.sector.code_changed" : "administration.sector.updated",
        entityType: "sector", entityId: id,
        details: { before: { code: existing.code, name: existing.name, is_active: existing.isActive },
          after: { code: rename ? input.code : existing.code,
            name: input.name ?? existing.name, is_active: input.is_active ?? existing.isActive },
          ...(input.import_alias !== undefined ? { import_alias_before: existing.importAlias, import_alias_after: input.import_alias } : {}),
          ...(input.badge_tone !== undefined ? { badge_tone_before: existing.badgeTone, badge_tone_after: input.badge_tone } : {}),
          reference_relation: "stakeholder.sectorId -> sector.id (stable)" } },
    });
    return updated.id;
  });
}

/**
 * A sector cannot be deleted while stakeholders or subsectors reference it.
 *
 * Locking the parent row BEFORE counting dependents prevents an in-flight
 * stakeholder assignment from racing with deletion. PostgreSQL FK writes
 * take KEY SHARE on the parent, which conflicts with FOR UPDATE. The
 * second statement runs after that lock is obtained under READ COMMITTED,
 * so existing relationships are never silently orphaned by ON DELETE SET NULL.
 */
export async function deleteSectorAdmin(idInput: unknown, actorId: string) {
  const id = identifier(idInput);
  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM sectors WHERE id = ${id} FOR UPDATE
    `;
    if (!locked.length) reject("SECTOR_NOT_FOUND", 404);

    const existing = await tx.sector.findUnique({
      where: { id },
      select: { code: true, name: true },
    });
    if (!existing) reject("SECTOR_NOT_FOUND", 404);

    const linked = await tx.stakeholder.count({ where: { sectorId: id } });
    if (linked > 0) reject("SECTOR_IN_USE", 409);
    const subsectors = await tx.referenceOption.count({ where: { sectorId: id } });
    if (subsectors > 0) reject("SECTOR_SUBSECTOR_IN_USE", 409);

    try {
      await tx.sector.delete({ where: { id } });
    } catch (error) {
      // An FK conflict must be a readable refusal, not an internal error.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
        reject("SECTOR_IN_USE", 409);
      }
      throw error;
    }
    await tx.auditLog.create({
      data: {
        actorId, action: "administration.sector.deleted",
        entityType: "sector", entityId: id,
        details: {
          code: existing.code, name: existing.name,
          stakeholder_count: 0,
        },
      },
    });
    return id;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
}
