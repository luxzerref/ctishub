import { Prisma } from "@prisma/client";
import { newInternalIdentity } from "@/lib/internal-identity";
import { vmImportConflictWhere, vmImportIdentity } from "@/modules/infrastructure/vm-assets/import-identity";

import { withPrismaTransaction } from "@/lib/with-prisma-transaction";
import { referenceCodeIsSelectable } from "@/modules/admin/reference-options";
import { VmAssetInputError } from "@/modules/infrastructure/vm-assets/contract";
import {
  assertIntegrationActor,
  integrationAuditMetadata,
  type IntegrationMutationContext,
} from "@/modules/auth/integration-context";
import { assertVmPermission } from "@/modules/infrastructure/authorization";
import type { VmAssetInput } from "@/modules/infrastructure/vm-assets/contract";

export class VmAssetVersionConflictError extends Error {
  constructor() {
    super("VM asset version conflict.");
    this.name = "VmAssetVersionConflictError";
  }
}

async function assertVmReferenceFields(
  tx: Prisma.TransactionClient,
  input: VmAssetInput,
  existing?: { operatingSystem: string | null; hypervisor: string | null; environment: string | null },
): Promise<void> {
  const fields = [
    ["vm_operating_system", input.operatingSystem, existing?.operatingSystem, "operating_system"],
    ["vm_hypervisor", input.hypervisor, existing?.hypervisor, "hypervisor"],
    ["vm_environment", input.environment, existing?.environment, "environment"],
  ] as const;
  for (const [category, code, previous, field] of fields) {
    if (code === undefined || code === null) continue;
    const active = await referenceCodeIsSelectable(tx, category, code, previous);
    if (!active) throw new VmAssetInputError("INVALID_FIELD", field);
  }
}

export async function createVmAsset(
  input: VmAssetInput,
  actorId: string,
  integration?: IntegrationMutationContext,
  transaction?: Prisma.TransactionClient,
  importedIdentity?: string,
): Promise<string> {
  const { name } = input;
  if (!name) throw new Error("Required VM asset fields are missing.");
  if (importedIdentity && (input.assetCode !== undefined || importedIdentity !== vmImportIdentity(input))) throw new Error("INVALID_IMPORT_IDENTITY");
  const generatedId = input.assetCode === undefined ? importedIdentity ?? newInternalIdentity() : undefined;
  const assetCode = input.assetCode ?? generatedId!;

  return withPrismaTransaction(transaction, async (transaction) => {
    await assertVmPermission(transaction, actorId, "vm-assets:create");
    if (integration) await assertIntegrationActor(transaction, actorId, integration);
    await assertVmReferenceFields(transaction, input);
    if (importedIdentity && await transaction.vmAsset.findFirst({ where: vmImportConflictWhere(input), select: { id: true } })) {
      throw new Error("VM_IMPORT_DUPLICATE");
    }
    const vmAsset = await transaction.vmAsset.create({
      data: {
        ...(generatedId ? { id: generatedId } : {}),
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
        ...integrationAuditMetadata(integration),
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
  integration?: IntegrationMutationContext,
  transaction?: Prisma.TransactionClient,
): Promise<boolean> {
  return withPrismaTransaction(transaction, async (transaction) => {
    await assertVmPermission(transaction, actorId, "vm-assets:update");
    if (integration) await assertIntegrationActor(transaction, actorId, integration);
    const existing = await transaction.vmAsset.findFirst({
      where: { id, archivedAt: null },
      select: { id: true, version: true, operatingSystem: true, hypervisor: true, environment: true },
    });
    if (!existing) return false;
    await assertVmReferenceFields(transaction, input, existing);
    if (integration?.expectedVersion !== undefined && existing.version !== integration.expectedVersion) {
      throw new VmAssetVersionConflictError();
    }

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

    const updated = await transaction.vmAsset.updateMany({
      where: {
        id,
        archivedAt: null,
        ...(input.operatingSystem !== undefined ? { operatingSystem: existing.operatingSystem } : {}),
        ...(input.hypervisor !== undefined ? { hypervisor: existing.hypervisor } : {}),
        ...(input.environment !== undefined ? { environment: existing.environment } : {}),
        ...(integration?.expectedVersion !== undefined ? { version: integration.expectedVersion } : {}),
      },
      data: { ...data, version: { increment: 1 } },
    });
    if (updated.count !== 1) throw new VmAssetVersionConflictError();
    await transaction.auditLog.create({
      data: {
        actorId,
        action: "vm_asset.updated",
        entityType: "vm_asset",
        entityId: id,
        ...integrationAuditMetadata(integration),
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
  integration?: IntegrationMutationContext,
  transaction?: Prisma.TransactionClient,
): Promise<boolean> {
  return withPrismaTransaction(transaction, async (transaction) => {
    await assertVmPermission(
      transaction,
      actorId,
      archived ? "vm-assets:archive" : "vm-assets:restore",
    );
    if (integration) await assertIntegrationActor(transaction, actorId, integration);
    const existing = await transaction.vmAsset.findUnique({
      where: { id },
      select: { id: true, archivedAt: true, version: true },
    });
    if (!existing) return false;
    if (integration?.expectedVersion !== undefined && existing.version !== integration.expectedVersion) {
      throw new VmAssetVersionConflictError();
    }
    if (Boolean(existing.archivedAt) === archived) return true;
    const updated = await transaction.vmAsset.updateMany({
      where: {
        id,
        ...(integration?.expectedVersion !== undefined ? { version: integration.expectedVersion } : {}),
      },
      data: { archivedAt: archived ? new Date() : null, version: { increment: 1 } },
    });
    if (updated.count !== 1) throw new VmAssetVersionConflictError();
    await transaction.auditLog.create({
      data: {
        actorId,
        action: archived ? "vm_asset.archived" : "vm_asset.restored",
        entityType: "vm_asset",
        entityId: id,
        ...integrationAuditMetadata(integration),
      },
    });
    return true;
  });
}
