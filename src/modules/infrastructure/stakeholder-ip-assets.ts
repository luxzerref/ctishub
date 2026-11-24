import { prisma } from "@/lib/prisma";
import { resolveWhitelistStatus, type WhitelistStatus } from "@/modules/stakeholders/whitelist-status";

export type StakeholderIpInventoryRow = {
  id: string;
  ip_cidr: string;
  label: string;
  domain_name: string | null;
  environment: string | null;
  whitelist_status: WhitelistStatus;
  valid_until: string | null;
  stakeholder: { id: string; code: string; name: string; legal_name: string | null };
};

export type StakeholderIpInventoryPage = {
  data: StakeholderIpInventoryRow[];
  next_cursor: string | null;
};

/** One source of truth: the stakeholder IP asset + latest whitelist request. */
export async function listStakeholderIpInventory(
  limit: number,
  cursor?: string,
  now = new Date(),
): Promise<StakeholderIpInventoryPage> {
  const rows = await prisma.stakeholderIpAsset.findMany({
    where: {
      stakeholder: { is: { archivedAt: null } },
      ...(cursor ? { id: { gt: cursor } } : {}),
    },
    orderBy: { id: "asc" },
    take: limit + 1,
    select: {
      id: true, ipCidr: true, label: true, domainName: true, environment: true,
      stakeholder: {
        select: { id: true, code: true, name: true, legalName: true },
      },
      requests: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { status: true, validUntil: true },
      },
    },
  });
  const more = rows.length > limit;
  const selected = more ? rows.slice(0, limit) : rows;
  return {
    data: selected.map(row => {
      const last = row.requests[0];
      return {
        id: row.id,
        ip_cidr: row.ipCidr,
        label: row.label,
        domain_name: row.domainName,
        environment: row.environment,
        whitelist_status: resolveWhitelistStatus(last, now),
        valid_until: last?.validUntil?.toISOString() ?? null,
        stakeholder: {
          id: row.stakeholder.id,
          code: row.stakeholder.code,
          name: row.stakeholder.name,
          legal_name: row.stakeholder.legalName,
        },
      };
    }),
    next_cursor: more ? selected.at(-1)?.id ?? null : null,
  };
}
