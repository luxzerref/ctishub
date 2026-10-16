import { prisma } from "@/lib/prisma";

export type VmAssetListQuery = {
  limit: number;
  cursor?: string;
  status?: string;
};

export async function listVmAssets(query: VmAssetListQuery, includeArchived: boolean) {
  const rows = await prisma.vmAsset.findMany({
    where: {
      ...(includeArchived ? {} : { archivedAt: null }),
      ...(query.status ? { status: query.status } : {}),
      ...(query.cursor ? { id: { gt: query.cursor } } : {}),
    },
    orderBy: { id: "asc" },
    take: query.limit + 1,
    select: {
      id: true,
      assetCode: true,
      name: true,
      hostname: true,
      ipAddress: true,
      username: true,
      operatingSystem: true,
      hypervisor: true,
      environment: true,
      vCPU: true,
      ramGB: true,
      storageGB: true,
      status: true,
      notes: true,
      location: true,
      owner: true,
      createdAt: true,
      updatedAt: true,
      archivedAt: true,
    },
  });
  const hasMore = rows.length > query.limit;
  const data = hasMore ? rows.slice(0, query.limit) : rows;
  return {
    data,
    next_cursor: hasMore ? (data.at(-1)?.id ?? null) : null,
  };
}

export async function getVmAsset(id: string) {
  return prisma.vmAsset.findFirst({
    where: { id, archivedAt: null },
    select: {
      id: true,
      assetCode: true,
      name: true,
      hostname: true,
      ipAddress: true,
      username: true,
      operatingSystem: true,
      hypervisor: true,
      environment: true,
      vCPU: true,
      ramGB: true,
      storageGB: true,
      status: true,
      notes: true,
      location: true,
      owner: true,
      createdAt: true,
      updatedAt: true,
      archivedAt: true,
    },
  });
}
