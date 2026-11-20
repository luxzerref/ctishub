import { prisma } from "@/lib/prisma";

export async function saveStakeholderLogo(
  stakeholderId: string,
  png: Uint8Array,
  actorId: string,
): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const stakeholder = await tx.stakeholder.findFirst({
      where: { id: stakeholderId, archivedAt: null },
      select: { id: true },
    });
    if (!stakeholder) return false;

    const dbBytes = Uint8Array.from(png);
    await tx.stakeholderLogo.upsert({
      where: { stakeholderId },
      create: { stakeholderId, mimeType: "image/png", bytes: dbBytes },
      update: { mimeType: "image/png", bytes: dbBytes },
    });
    await tx.auditLog.create({
      data: {
        actorId,
        action: "stakeholder.logo.updated",
        entityType: "stakeholder",
        entityId: stakeholderId,
        message: "Stakeholder logo updated.",
        details: { mime_type: "image/png", file_bytes: png.byteLength },
      },
    });
    await tx.stakeholderActivity.create({
      data: { stakeholderId, category: "stakeholder", description: "Logo instansi diperbarui." },
    });
    return true;
  });
}

export async function deleteStakeholderLogo(stakeholderId: string, actorId: string): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const stakeholder = await tx.stakeholder.findFirst({
      where: { id: stakeholderId, archivedAt: null },
      select: { id: true },
    });
    if (!stakeholder) return false;
    const { count } = await tx.stakeholderLogo.deleteMany({ where: { stakeholderId } });
    if (count) {
      await tx.auditLog.create({
        data: {
          actorId,
          action: "stakeholder.logo.deleted",
          entityType: "stakeholder",
          entityId: stakeholderId,
          message: "Stakeholder logo reset to default.",
        },
      });
      await tx.stakeholderActivity.create({
        data: { stakeholderId, category: "stakeholder", description: "Logo instansi dikembalikan ke gambar default." },
      });
    }
    return true;
  });
}
