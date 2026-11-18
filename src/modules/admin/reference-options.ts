import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import {
  booleanField, identifier, optionalText, reject, requiredText,
} from "@/modules/admin/common";

export const referenceCategories = [
  { code: "organization_type", label: "Jenis Organisasi", permission: "stakeholders:read" },
  { code: "activity_type", label: "Jenis Kegiatan", permission: "activities:read" },
  { code: "vm_environment", label: "Lingkungan VM", permission: "vm-assets:read" },
  { code: "vm_operating_system", label: "Sistem Operasi VM", permission: "vm-assets:read" },
  { code: "vm_hypervisor", label: "Hypervisor", permission: "vm-assets:read" },
] as const;

export type ReferenceCategory = (typeof referenceCategories)[number]["code"];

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

export async function listReferenceOptionsAdmin(category: ReferenceCategory) {
  return prisma.referenceOption.findMany({
    where: { category },
    select: {
      id: true, category: true, code: true, label: true, description: true,
      sortOrder: true, isActive: true,
    },
    orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
    take: 500,
  });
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
