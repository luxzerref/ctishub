import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import {
  booleanField, identifier, optionalText, reject, requiredText,
} from "@/modules/admin/common";

import { isProtectedReferenceOption, referenceCategories, type ReferenceCategory } from "@/modules/reference/catalog";

export { referenceCategories };
export type { ReferenceCategory };

export type ReferenceWrite = {
  category?: ReferenceCategory;
  code?: string;
  label?: string;
  description?: string | null;
  sort_order?: number;
  is_active?: boolean;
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
  const code = requiredText(data.code, 64).toUpperCase();
  if (!/^[A-Z][A-Z0-9_]{1,63}$/.test(code)) reject("INVALID_REFERENCE_CODE");
  return {
    category, code, label: requiredText(data.label, 160),
    description: optionalText(data.description, 1000),
    is_active: data.is_active === undefined ? true : booleanField(data.is_active),
    sort_order: data.sort_order === undefined ? 0 : sortOrder(data.sort_order),
  };
}

export function parseReferenceUpdate(data: Record<string, unknown>): ReferenceWrite {
  if (!Object.keys(data).length) reject("EMPTY_UPDATE");
  return {
    ...("label" in data ? { label: requiredText(data.label, 160) } : {}),
    ...("description" in data ? { description: optionalText(data.description, 1000) } : {}),
    ...("sort_order" in data ? { sort_order: sortOrder(data.sort_order) } : {}),
    ...("is_active" in data ? { is_active: booleanField(data.is_active) } : {}),
  };
}

type UsageCountClient = Pick<Prisma.TransactionClient, "stakeholder" | "ctisActivity" | "vmAsset">;

/** Codes are stored on operational records as plain text (not foreign keys). */
async function countReferenceUsage(
  client: UsageCountClient, category: ReferenceCategory, code: string,
): Promise<number> {
  switch (category) {
    case "organization_type":
      return client.stakeholder.count({ where: { stakeholderType: code } });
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

async function listReferenceUsageCounts(
  category: ReferenceCategory, codes: string[],
): Promise<Map<string, number>> {
  if (!codes.length) return new Map();

  switch (category) {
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
      id: true, category: true, code: true, label: true, description: true,
      sortOrder: true, isActive: true,
    },
    orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
    take: 500,
  });
  const usage = await listReferenceUsageCounts(category, options.map((row) => row.code));
  return options.map((row) => ({
    ...row,
    usageCount: usage.get(row.code) ?? 0,
    isProtected: isProtectedReferenceOption(category, row.code),
  }));
}

export async function listActiveReferenceOptions(category: ReferenceCategory) {
  return prisma.referenceOption.findMany({
    where: { category, isActive: true },
    select: { code: true, label: true },
    orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
    take: 500,
  });
}

/** Existing values remain valid on their original records even after retirement. */
export async function referenceCodeIsSelectable(
  tx: Pick<Prisma.TransactionClient, "referenceOption">,
  category: ReferenceCategory,
  code: string,
  oldCode?: string | null,
): Promise<boolean> {
  if (code === oldCode) return true;
  const option = await tx.referenceOption.findUnique({
    where: { category_code: { category, code } },
    select: { isActive: true },
  });
  return option?.isActive ?? false;
}

export async function createReferenceOption(input: ReferenceWrite, actorId: string) {
  return prisma.$transaction(async (tx) => {
    const total = await tx.referenceOption.count({ where: { category: input.category! } });
    if (total >= 500) reject("REFERENCE_CATEGORY_FULL", 409);
    const duplicateLabel = await tx.referenceOption.findFirst({
      where: { category: input.category, label: { equals: input.label!, mode: "insensitive" } },
      select: { id: true },
    });
    if (duplicateLabel) reject("REFERENCE_ALREADY_EXISTS", 409);
    const record = await tx.referenceOption.create({
      data: {
        category: input.category!, code: input.code!, label: input.label!,
        description: input.description ?? null,
        sortOrder: input.sort_order ?? 0, isActive: input.is_active ?? true,
      },
      select: { id: true },
    });
    await tx.auditLog.create({
      data: {
        actorId, action: "administration.reference.created",
        entityType: "reference_option", entityId: record.id,
        details: { category: input.category, code: input.code, label: input.label },
      },
    });
    return record.id;
  });
}

export async function updateReferenceOption(idInput: unknown, input: ReferenceWrite, actorId: string) {
  const id = identifier(idInput);
  return prisma.$transaction(async (tx) => {
    const current = await tx.referenceOption.findUnique({ where: { id } });
    if (!current) reject("REFERENCE_NOT_FOUND", 404);
    if (input.label !== undefined && input.label.toLowerCase() !== current.label.toLowerCase()) {
      const duplicateLabel = await tx.referenceOption.findFirst({
        where: {
          category: current.category, id: { not: id },
          label: { equals: input.label, mode: "insensitive" },
        },
        select: { id: true },
      });
      if (duplicateLabel) reject("REFERENCE_ALREADY_EXISTS", 409);
    }
    await tx.referenceOption.update({
      where: { id },
      data: {
        ...(input.label !== undefined ? { label: input.label } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.sort_order !== undefined ? { sortOrder: input.sort_order } : {}),
        ...(input.is_active !== undefined ? { isActive: input.is_active } : {}),
      },
    });
    await tx.auditLog.create({
      data: {
        actorId, action: "administration.reference.updated",
        entityType: "reference_option", entityId: id,
        details: {
          category: current.category, code: current.code,
          before: { label: current.label, sort_order: current.sortOrder, is_active: current.isActive },
          after: {
            label: input.label ?? current.label,
            sort_order: input.sort_order ?? current.sortOrder,
            is_active: input.is_active ?? current.isActive,
          },
        },
      },
    });
    return id;
  });
}

/**
 * Only unused reference codes are removable. Operational records persist codes
 * as plain text, so there is no database FK to prevent dangling values.
 * Check the corresponding table again inside the same transaction. Existing
 * data must be preserved; deactivate a used option instead.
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

    await tx.referenceOption.delete({ where: { id } });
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
