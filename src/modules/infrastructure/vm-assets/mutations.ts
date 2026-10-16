import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { assertVmPermission } from "@/modules/infrastructure/authorization";
import type { VmAssetInput } from "@/modules/infrastructure/vm-assets/contract";

export async function createVmAsset(input: VmAssetInput, actorId: string): Promise<string> {
  const { assetCode, name } = input;
  if (!assetCode || !name) throw new Error("Required VM asset fields are missing.");

  return prisma.$transaction(async (transaction) => {
    await assertVmPermission(transaction, actorId, "vm-assets:create");
    const vmAsset = await transaction.vmAsset.create({
      data: {
        assetCode,
        name,
        hostname: input.hostname ?? null,
        ipAddress: input.ipAddress ?? null,
        username: input.username ?? null,
        operatingSystem: input.operatingSystem ?? null,
        hypervisor: input.hypervisor ?? null,
        environment: input.environment ?? null,
        vCPU: input.vCPU ?? null,
        ramGB:
          input.ramGB === undefined || input.ramGB === null
            ? null
            : new Prisma.Decimal(input.ramGB),
        storageGB:
          input.storageGB === undefined || input.storageGB === null
            ? null
            : new Prisma.Decimal(input.storageGB),
        status: input.status ?? "active",
        notes: input.notes ?? null,
        location: input.location ?? null,
        owner: input.owner ?? null,
      },
      select: { id: true },
    });
    await transaction.auditLog.create({
      data: {
        actorId,
        action: "vm_asset.created",
        entityType: "vm_asset",
        entityId: vmAsset.id,
        details: { changed_fields: Object.keys(input).sort() },
      },
    });
    return vmAsset.id;
  });
}

export async function updateVmAsset(
  id: string,
  input: VmAssetInput,
  actorId: string,
): Promise<boolean> {
  return prisma.$transaction(async (transaction) => {
    await assertVmPermission(transaction, actorId, "vm-assets:update");
    const existing = await transaction.vmAsset.findFirst({
      where: { id, archivedAt: null },
      select: { id: true },
    });
    if (!existing) return false;

    const data: Prisma.VmAssetUpdateInput = {};
    if (input.assetCode !== undefined) data.assetCode = input.assetCode;
    if (input.name !== undefined) data.name = input.name;
    if (input.hostname !== undefined) data.hostname = input.hostname;
    if (input.ipAddress !== undefined) data.ipAddress = input.ipAddress;
    if (input.username !== undefined) data.username = input.username;
    if (input.operatingSystem !== undefined) data.operatingSystem = input.operatingSystem;
    if (input.hypervisor !== undefined) data.hypervisor = input.hypervisor;
    if (input.environment !== undefined) data.environment = input.environment;
    if (input.vCPU !== undefined) data.vCPU = input.vCPU;
    if (input.ramGB !== undefined) {
      data.ramGB = input.ramGB === null ? null : new Prisma.Decimal(input.ramGB);
    }
    if (input.storageGB !== undefined) {
      data.storageGB = input.storageGB === null ? null : new Prisma.Decimal(input.storageGB);
    }
    if (input.status !== undefined) data.status = input.status;
    if (input.notes !== undefined) data.notes = input.notes;
    if (input.location !== undefined) data.location = input.location;
    if (input.owner !== undefined) data.owner = input.owner;

    await transaction.vmAsset.update({ where: { id }, data });
    await transaction.auditLog.create({
      data: {
        actorId,
        action: "vm_asset.updated",
        entityType: "vm_asset",
        entityId: id,
        details: { changed_fields: Object.keys(input).sort() },
      },
    });
    return true;
  });
}

export async function setVmAssetArchived(
  id: string,
  archived: boolean,
  actorId: string,
): Promise<boolean> {
  return prisma.$transaction(async (transaction) => {
    await assertVmPermission(
      transaction,
      actorId,
      archived ? "vm-assets:archive" : "vm-assets:restore",
    );
    const existing = await transaction.vmAsset.findUnique({
      where: { id },
      select: { id: true, archivedAt: true },
    });
    if (!existing || Boolean(existing.archivedAt) === archived) return Boolean(existing);
    await transaction.vmAsset.update({
      where: { id },
      data: { archivedAt: archived ? new Date() : null },
    });
    await transaction.auditLog.create({
      data: {
        actorId,
        action: archived ? "vm_asset.archived" : "vm_asset.restored",
        entityType: "vm_asset",
        entityId: id,
      },
    });
    return true;
  });
}
