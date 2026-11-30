import { Prisma } from "@prisma/client";
import { newInternalIdentity } from "@/lib/internal-identity";
import { masterDataStyleData, parseMasterDataStyle, type MasterDataStyleWrite } from "@/modules/admin/master-data-style-input";

import { prisma } from "@/lib/prisma";
import {
  booleanField, identifier, optionalText, reject, requiredText,
} from "@/modules/admin/common";

import { isProtectedReferenceOption, referenceCategories, type ReferenceCategory } from "@/modules/reference/catalog";

export { referenceCategories };
export type { ReferenceCategory };

export type ReferenceWrite = MasterDataStyleWrite & {
  category?: ReferenceCategory;
  code?: string;
  expected_code?: string;
  confirm_code_change?: boolean;
  label?: string;
  description?: string | null;
  sort_order?: number;
  is_active?: boolean;
  sector_id?: string | null;
  supervisor_id?: string | null;
};

export function parseReferenceCategory(value: unknown): ReferenceCategory {
  const category = referenceCategories.find((item) => item.code === value);
  if (!category) reject("INVALID_REFERENCE_CATEGORY");
  return category.code;
}

export function referencePermission(category: ReferenceCategory): string {
  return referenceCategories.find((item) => item.code === category)!.permission;
}

function sortOrder(input: unknown): number {
  if (typeof input !== "number" || !Number.isInteger(input) || input < 0 || input > 10000) {
    reject("INVALID_SORT_ORDER");
  }
  return input;
}

export function parseReferenceCreate(data: Record<string, unknown>): ReferenceWrite {
  const category = parseReferenceCategory(data.category);
  const code = data.code === undefined ? undefined : requiredText(data.code, 64).toUpperCase();
  if (code !== undefined && !/^[A-Z][A-Z0-9_]{1,63}$/.test(code)) reject("INVALID_REFERENCE_CODE");
  // Nine baseline ownership codes remain reserved; extensions start at OWN010.
  if ("supervisor_id" in data && category !== "ctis_label") reject("INVALID_FIELD");
  if ((category === "sector_supervisor" || category === "ctis_label") && code !== undefined) reject("INVALID_REFERENCE_CODE");
  if (category === "ownership_type" && code !== undefined && !/^OWN(?:0[1-9][0-9]|[1-9][0-9]{2})$/.test(code)) {
    reject("INVALID_OWNERSHIP_CODE");
  }
  return {
    ...parseMasterDataStyle(data),
    category, code, label: requiredText(data.label, 160),
    description: optionalText(data.description, 1000),
    is_active: data.is_active === undefined ? true : booleanField(data.is_active),
    sort_order: data.sort_order === undefined ? 0 : sortOrder(data.sort_order),
    ...(category === "ctis_label" ? { supervisor_id: data.supervisor_id == null || data.supervisor_id === "" ? null : identifier(data.supervisor_id) } : {}),
    sector_id: category === "industry_subsector"
      ? identifier(data.sector_id)
      : undefined,
  };
}

export function parseReferenceUpdate(data: Record<string, unknown>): ReferenceWrite {
  if (!Object.keys(data).length) reject("EMPTY_UPDATE");
  const code = "code" in data ? requiredText(data.code, 64).toUpperCase() : undefined;
  if (code && !/^[A-Z][A-Z0-9_]{1,63}$/.test(code)) reject("INVALID_REFERENCE_CODE");
  return {
    ...parseMasterDataStyle(data),
    ...(code !== undefined ? { code } : {}),
    ...( "sector_id" in data ? { sector_id: identifier(data.sector_id) } : {}),
    ...("supervisor_id" in data ? { supervisor_id: data.supervisor_id == null || data.supervisor_id === "" ? null : identifier(data.supervisor_id) } : {}),
    ...("expected_code" in data ? { expected_code: requiredText(data.expected_code, 64) } : {}),
    ...("confirm_code_change" in data
      ? { confirm_code_change: booleanField(data.confirm_code_change) } : {}),
    ...("label" in data ? { label: requiredText(data.label, 160) } : {}),
    ...("description" in data ? { description: optionalText(data.description, 1000) } : {}),
    ...("sort_order" in data ? { sort_order: sortOrder(data.sort_order) } : {}),
    ...("is_active" in data ? { is_active: booleanField(data.is_active) } : {}),
  };
}

type UsageCountClient = Pick<Prisma.TransactionClient, "stakeholder" | "referenceOption" | "ctisActivity" | "vmAsset">;

/** Count all dependencies, including archived records and child Master Data. */
async function countReferenceUsage(
  client: UsageCountClient, category: ReferenceCategory, code: string,
): Promise<number> {
  switch (category) {
    case "organization_type":
      return client.stakeholder.count({ where: { stakeholderType: code } });
    case "ownership_type": {
      const option = await client.referenceOption.findUnique({ where: { category_code: { category, code } }, select: { id: true } });
      return option ? client.stakeholder.count({ where: { ownershipOptionId: option.id } }) : 0;
    }
    case "industry_subsector": {
      const option = await client.referenceOption.findUnique({ where: { category_code: { category, code } }, select: { id: true } });
      return option ? client.stakeholder.count({ where: { subsectorOptionId: option.id } }) : 0;
    }
    case "sector_supervisor": {
      const option = await client.referenceOption.findUnique({ where: { category_code: { category, code } }, select: { id: true } });
      if (!option) return 0;
      return await client.stakeholder.count({ where: { sectorSupervisorOptionId: option.id } }) +
        await client.referenceOption.count({ where: { supervisorOptionId: option.id } });
    }
    case "ctis_label":
      return client.stakeholder.count({ where: { ctisLabelCode: code } });
    case "activity_type":
      return client.ctisActivity.count({ where: { activityType: code } });
    case "vm_environment":
      return client.vmAsset.count({ where: { environment: code } });
    case "vm_operating_system":
      return client.vmAsset.count({ where: { operatingSystem: code } });
    case "vm_hypervisor":
      return client.vmAsset.count({ where: { hypervisor: code } });
  }
}

/**
 * Migrates only the operational code field; record IDs and all relations stay
 * untouched. Archived records count too. Version increments invalidate stale
 * row mutations and support integrations that use expectedVersion.
 */
async function migrateReferenceUsage(
  tx: Prisma.TransactionClient, category: ReferenceCategory, from: string, to: string,
): Promise<number> {
  switch (category) {
    // Ownership and subsector codes are presentation values; stakeholders use
    // the immutable ReferenceOption.id foreign key, so no bulk update is needed.
    case "ownership_type":
    case "industry_subsector":
    case "sector_supervisor":
    case "ctis_label":
      return 0;
    case "organization_type": {
      const result = await tx.stakeholder.updateMany({
        where: { stakeholderType: from },
        data: { stakeholderType: to, version: { increment: 1 } },
      });
      return result.count;
    }
    case "activity_type": {
      const result = await tx.ctisActivity.updateMany({
        where: { activityType: from },
        data: { activityType: to, version: { increment: 1 } },
      });
      return result.count;
    }
    case "vm_environment": {
      const result = await tx.vmAsset.updateMany({
        where: { environment: from },
        data: { environment: to, version: { increment: 1 } },
      });
      return result.count;
    }
    case "vm_operating_system": {
      const result = await tx.vmAsset.updateMany({
        where: { operatingSystem: from },
        data: { operatingSystem: to, version: { increment: 1 } },
      });
      return result.count;
    }
    case "vm_hypervisor": {
      const result = await tx.vmAsset.updateMany({
        where: { hypervisor: from },
        data: { hypervisor: to, version: { increment: 1 } },
      });
      return result.count;
    }
  }
}

async function listReferenceUsageCounts(
  category: ReferenceCategory, options: Array<{ id: string; code: string }>,
): Promise<Map<string, number>> {
  if (!options.length) return new Map();
  const codes = options.map((row) => row.code);

  switch (category) {
    case "ownership_type":
    case "industry_subsector": {
      const byId = new Map(options.map((option) => [option.id, option.code]));
      if (category === "ownership_type") {
        const groups = await prisma.stakeholder.groupBy({ by: ["ownershipOptionId"],
          where: { ownershipOptionId: { in: [...byId.keys()] } }, _count: { _all: true } });
        return new Map(groups.map((g) => [byId.get(g.ownershipOptionId ?? "") ?? "", g._count._all]));
      }
      const groups = await prisma.stakeholder.groupBy({ by: ["subsectorOptionId"],
        where: { subsectorOptionId: { in: [...byId.keys()] } }, _count: { _all: true } });
      return new Map(groups.map((g) => [byId.get(g.subsectorOptionId ?? "") ?? "", g._count._all]));
    }
    case "sector_supervisor":
    case "ctis_label": {
      const counts = await Promise.all(options.map(async option => [option.code, await countReferenceUsage(prisma, category, option.code)] as const));
      return new Map(counts);
    }
    case "organization_type": {
      const counts = await prisma.stakeholder.groupBy({
        by: ["stakeholderType"],
        where: { stakeholderType: { in: codes } },
        _count: { _all: true },
      });
      return new Map(counts.map((row) => [row.stakeholderType ?? "", row._count._all]));
    }
    case "activity_type": {
      const counts = await prisma.ctisActivity.groupBy({
        by: ["activityType"],
        where: { activityType: { in: codes } },
        _count: { _all: true },
      });
      return new Map(counts.map((row) => [row.activityType, row._count._all]));
    }
    case "vm_environment": {
      const counts = await prisma.vmAsset.groupBy({
        by: ["environment"],
        where: { environment: { in: codes } },
        _count: { _all: true },
      });
      return new Map(counts.map((row) => [row.environment ?? "", row._count._all]));
    }
    case "vm_operating_system": {
      const counts = await prisma.vmAsset.groupBy({
        by: ["operatingSystem"],
        where: { operatingSystem: { in: codes } },
        _count: { _all: true },
      });
      return new Map(counts.map((row) => [row.operatingSystem ?? "", row._count._all]));
    }
    case "vm_hypervisor": {
      const counts = await prisma.vmAsset.groupBy({
        by: ["hypervisor"],
        where: { hypervisor: { in: codes } },
        _count: { _all: true },
      });
      return new Map(counts.map((row) => [row.hypervisor ?? "", row._count._all]));
    }
  }
}

export async function listReferenceOptionsAdmin(category: ReferenceCategory) {
  const options = await prisma.referenceOption.findMany({
    where: { category },
    select: {
      id: true, category: true, code: true, label: true, description: true, importAlias: true, badgeTone: true,
      sectorId: true, sortOrder: true, isActive: true,
      ...(category === "ctis_label" ? { supervisorOptionId: true, supervisorOption: { select: { label: true } } } : {}),
      ...(category === "sector_supervisor" ? { _count: { select: { stakeholderSupervisors: true, supervisedLabels: true } } } : {}),
    },
    // User-facing choices are alphabetical; legacy sortOrder is no longer used.
    orderBy: [{ label: "asc" }, { code: "asc" }],
    take: 500,
  });
  const usage = category === "sector_supervisor"
    ? new Map<string, number>() : await listReferenceUsageCounts(category, options);
  return options.map((row) => {
    const supervisorUsage = category === "sector_supervisor" ? row._count : undefined;
    return {
      ...row,
      ...(supervisorUsage ? { supervisorUsage } : {}),
      usageCount: supervisorUsage
        ? supervisorUsage.stakeholderSupervisors + supervisorUsage.supervisedLabels
        : usage.get(row.code) ?? 0,
      isProtected: isProtectedReferenceOption(category, row.code),
    };
  });
}

export async function listActiveReferenceOptions(category: ReferenceCategory, sectorId?: string | null, includeInactive = false) {
  // A subsector is meaningful only relative to a chosen sector.
  if (category === "industry_subsector" && !sectorId) return [];
  return prisma.referenceOption.findMany({
    where: { category, ...(includeInactive ? {} : { isActive: true }),
      ...(category === "industry_subsector" ? { sectorId: sectorId! } : {}),
      ...(category === "organization_type" ? { code: { not: "organization" } } : {}),
    },
    select: { code: true, label: true, badgeTone: true, ...(category === "sector_supervisor" || category === "ctis_label" ? { id: true, isActive: true, supervisorOption: { select: { code: true } } } : {}) },
    orderBy: [{ label: "asc" }, { code: "asc" }],
    take: 500,
  });
}

/** Existing values remain valid on their original records even after retirement. */
export async function referenceCodeIsSelectable(
  tx: Pick<Prisma.TransactionClient, "$queryRaw">,
  category: ReferenceCategory,
  code: string,
  oldCode?: string | null,
): Promise<boolean> {
  // FOR KEY SHARE blocks changes to the unique (category, code) key until the
  // writing transaction commits. This prevents a code rename from racing
  // against regular stakeholder/activity/VM writes validated with this helper.
  const rows = await tx.$queryRaw<Array<{ isActive: boolean }>>`
    SELECT "isActive" FROM reference_options
    WHERE category = ${category} AND code = ${code}
    FOR KEY SHARE
  `;
  // Preserve the ability to edit a legacy record with an unchanged retired code.
  // Writers additionally compare the previously-read code on UPDATE, so a
  // stale browser cannot reintroduce an old value after a bulk rename.
  if (code === oldCode) return true;
  return rows[0]?.isActive ?? false;
}

export async function createReferenceOption(input: ReferenceWrite, actorId: string) {
  return prisma.$transaction(async (tx) => {
    const total = await tx.referenceOption.count({ where: { category: input.category! } });
    if (total >= 500) reject("REFERENCE_CATEGORY_FULL", 409);
    if (input.category === "organization_type") {
      // Organization type taxonomy remains limited to nine fixed categories.
      reject("REFERENCE_FIXED_TAXONOMY", 409);
    }
    if (input.supervisor_id !== undefined && input.category !== "ctis_label") reject("INVALID_FIELD");
    if (input.supervisor_id && !await tx.referenceOption.findFirst({ where: { id: input.supervisor_id, category: "sector_supervisor", isActive: true }, select: { id: true } })) reject("INVALID_SUPERVISOR");
    if (input.category === "industry_subsector") {
      const sector = await tx.sector.findFirst({ where: { id: input.sector_id!, isActive: true }, select: { id: true } });
      if (!sector) reject("INVALID_SECTOR");
    }
    const duplicateLabel = await tx.referenceOption.findFirst({
      where: { category: input.category,
        ...(input.category === "industry_subsector" ? { sectorId: input.sector_id } : {}),
        label: { equals: input.label!, mode: "insensitive" } },
      select: { id: true },
    });
    if (duplicateLabel) reject("REFERENCE_ALREADY_EXISTS", 409);
    const generatedId = input.code === undefined ? newInternalIdentity() : undefined;
    const legacyCode = input.code ?? generatedId!;
    const record = await tx.referenceOption.create({
      data: {
        ...(generatedId ? { id: generatedId } : {}),
        category: input.category!, code: legacyCode, label: input.label!,
        description: input.description ?? null,
        sectorId: input.category === "industry_subsector" ? input.sector_id : null,
        sortOrder: input.sort_order ?? 0, isActive: input.is_active ?? true,
        ...masterDataStyleData(input),
        ...(input.category === "ctis_label" ? { supervisorOptionId: input.supervisor_id ?? null } : {}),
      },
      select: { id: true },
    });
    await tx.auditLog.create({
      data: {
        actorId, action: "administration.reference.created",
        entityType: "reference_option", entityId: record.id,
        details: { category: input.category, code: legacyCode, label: input.label, ...masterDataStyleData(input) },
      },
    });
    return record.id;
  });
}

export async function updateReferenceOption(idInput: unknown, input: ReferenceWrite, actorId: string) {
  const id = identifier(idInput);
  return prisma.$transaction(async (tx) => {
    // Lock this code before touching any operational record. Normal writers
    // take FOR KEY SHARE via referenceCodeIsSelectable and therefore finish
    // before we migrate their codes, or validate against the new catalog.
    const locked = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM reference_options WHERE id = ${id} FOR UPDATE
    `;
    if (!locked.length) reject("REFERENCE_NOT_FOUND", 404);
    const current = await tx.referenceOption.findUnique({ where: { id } });
    if (!current) reject("REFERENCE_NOT_FOUND", 404);

    if (input.sector_id !== undefined) {
      if (current.category !== "industry_subsector") reject("INVALID_FIELD");
      if (!input.sector_id) reject("INVALID_SECTOR");
      const sector = await tx.sector.findFirst({ where: { id: input.sector_id, isActive: true }, select: { id: true } });
      if (!sector) reject("INVALID_SECTOR");
    }
    if (input.sector_id && input.sector_id !== current.sectorId &&
        await countReferenceUsage(tx, parseReferenceCategory(current.category), current.code) > 0) {
      reject("REFERENCE_IN_USE", 409);
    }
    if (input.supervisor_id !== undefined) {
      if (current.category !== "ctis_label") reject("INVALID_FIELD");
      if (input.supervisor_id !== current.supervisorOptionId) {
        if (input.supervisor_id && !await tx.referenceOption.findFirst({
          where: { id: input.supervisor_id, category: "sector_supervisor", isActive: true }, select: { id: true },
        })) reject("INVALID_SUPERVISOR");
        if (await tx.stakeholder.count({ where: { ctisLabelOptionId: id,
          sectorSupervisorOptionId: { not: null },
          ...(input.supervisor_id ? { NOT: { sectorSupervisorOptionId: input.supervisor_id } } : {}),
        } })) reject("REFERENCE_IN_USE", 409);
      }
    }
    const renamed = input.code !== undefined && input.code !== current.code;
    if (renamed) {
      if (current.category === "sector_supervisor" || current.category === "ctis_label") reject("INVALID_REFERENCE_CODE");
      // Keep ownership extensions inside OWN010–OWN999 on rename as well.
      if (current.category === "ownership_type" && !/^OWN(?:0[1-9][0-9]|[1-9][0-9]{2})$/.test(input.code!)) {
        reject("INVALID_OWNERSHIP_CODE");
      }
      if (input.expected_code !== current.code) reject("REFERENCE_CODE_CHANGED", 409);
      if (isProtectedReferenceOption(parseReferenceCategory(current.category), current.code)) {
        reject("REFERENCE_DEFAULT_PROTECTED", 409);
      }
      if (!input.confirm_code_change) reject("CODE_CHANGE_CONFIRMATION_REQUIRED");
      const duplicate = await tx.referenceOption.findUnique({
        where: { category_code: { category: current.category, code: input.code! } },
        select: { id: true },
      });
      if (duplicate && duplicate.id !== id) reject("REFERENCE_CODE_EXISTS", 409);
    }
    if (input.label !== undefined && input.label.toLowerCase() !== current.label.toLowerCase()) {
      const duplicateLabel = await tx.referenceOption.findFirst({
        where: {
          category: current.category, id: { not: id },
          ...(current.category === "industry_subsector" ? { sectorId: input.sector_id ?? current.sectorId } : {}),
          label: { equals: input.label, mode: "insensitive" },
        },
        select: { id: true },
      });
      if (duplicateLabel) reject("REFERENCE_ALREADY_EXISTS", 409);
    }
    await tx.referenceOption.update({
      where: { id },
      data: {
        ...masterDataStyleData(input),
        ...(renamed ? { code: input.code } : {}),
        ...(input.label !== undefined ? { label: input.label } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.sector_id !== undefined ? { sectorId: input.sector_id } : {}),
        ...(input.sort_order !== undefined ? { sortOrder: input.sort_order } : {}),
        ...(input.supervisor_id !== undefined ? { supervisorOptionId: input.supervisor_id } : {}),
        ...(input.is_active !== undefined ? { isActive: input.is_active } : {}),
      },
    });
    const migrated = renamed
      ? await migrateReferenceUsage(tx, parseReferenceCategory(current.category), current.code, input.code!)
      : 0;
    await tx.auditLog.create({
      data: {
        actorId,
        action: renamed ? "administration.reference.code_changed" : "administration.reference.updated",
        entityType: "reference_option", entityId: id,
        details: {
          category: current.category,
          before: {
            code: current.code, label: current.label,
            sort_order: current.sortOrder, is_active: current.isActive,
          },
          after: {
            code: renamed ? input.code : current.code,
            label: input.label ?? current.label,
            sort_order: input.sort_order ?? current.sortOrder,
            is_active: input.is_active ?? current.isActive,
          },
          ...(input.supervisor_id !== undefined ? { supervisor_before: current.supervisorOptionId, supervisor_after: input.supervisor_id } : {}),
          ...(input.import_alias !== undefined ? { import_alias_before: current.importAlias, import_alias_after: input.import_alias } : {}),
          ...(input.badge_tone !== undefined ? { badge_tone_before: current.badgeTone, badge_tone_after: input.badge_tone } : {}),
          migrated_records: migrated,
        },
      },
    });
    return id;
  });
}

/**
 * Only unused reference options are removable. Check both operational
 * records and Master Data relationships inside the same transaction.
 * Preserve existing data; deactivate a used option instead.
 */
export async function deleteReferenceOption(idInput: unknown, actorId: string) {
  const id = identifier(idInput);
  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM reference_options WHERE id = ${id} FOR UPDATE
    `;
    if (!locked.length) reject("REFERENCE_NOT_FOUND", 404);

    const existing = await tx.referenceOption.findUnique({
      where: { id },
      select: { category: true, code: true, label: true },
    });
    if (!existing) reject("REFERENCE_NOT_FOUND", 404);

    const category = parseReferenceCategory(existing.category);
    if (isProtectedReferenceOption(category, existing.code)) {
      reject("REFERENCE_DEFAULT_PROTECTED", 409);
    }

    const linked = await countReferenceUsage(tx, category, existing.code);
    if (linked > 0) reject("REFERENCE_IN_USE", 409);

    try {
      await tx.referenceOption.delete({ where: { id } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
        reject("REFERENCE_IN_USE", 409);
      }
      throw error;
    }
    await tx.auditLog.create({
      data: {
        actorId, action: "administration.reference.deleted",
        entityType: "reference_option", entityId: id,
        details: {
          category, code: existing.code, label: existing.label,
          usage_count: 0,
        },
      },
    });
    return id;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
}
