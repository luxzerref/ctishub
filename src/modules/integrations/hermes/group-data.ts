/** Safe Telegram-group metadata. Never return contacts, secrets, notes, NDAs, or internal IDs of users. */
import { prisma } from "@/lib/prisma";
import { HermesGatewayError } from "@/modules/integrations/hermes/gateway";

export async function readGroupData(url: URL) {
  for (const key of url.searchParams.keys()) {
    if (!['resource', 'page'].includes(key)) throw new HermesGatewayError(400, 'INVALID_QUERY');
  }
  const resource = url.searchParams.get('resource');
  const pageText = url.searchParams.get('page') ?? '1';
  if (!/^[1-9]\d{0,1}$/.test(pageText) || Number(pageText) > 20) throw new HermesGatewayError(400, 'INVALID_QUERY');
  const page = Number(pageText);
  const pagination = { take: 5, skip: (page - 1) * 5 };

  switch (resource) {
    case 'dashboard': {
      const [stakeholders, activities, vm_assets] = await Promise.all([
        prisma.stakeholder.count({ where: { archivedAt: null } }),
        prisma.ctisActivity.count({ where: { archivedAt: null } }),
        prisma.vmAsset.count({ where: { archivedAt: null } }),
      ]);
      return { resource, counts: { stakeholders, activities, vm_assets } };
    }
    case 'stakeholder': {
      const rows = await prisma.stakeholder.findMany({
        where: { archivedAt: null, stakeholderType: 'organization' },
        orderBy: { createdAt: 'desc' }, ...pagination,
        select: { id: true, code: true, name: true, status: true, version: true },
      });
      return { resource, page, rows };
    }
    case 'activity': {
      const rows = await prisma.ctisActivity.findMany({
        where: { archivedAt: null }, orderBy: { startsAt: 'desc' }, ...pagination,
        select: { id: true, title: true, activityType: true, startsAt: true, endsAt: true, status: true, version: true },
      });
      return { resource, page, rows };
    }
    case 'vm_asset': {
      const rows = await prisma.vmAsset.findMany({
        where: { archivedAt: null }, orderBy: { createdAt: 'desc' }, ...pagination,
        select: { id: true, assetCode: true, name: true, environment: true, status: true, version: true },
      });
      return { resource, page, rows };
    }
    default:
      throw new HermesGatewayError(400, 'UNSUPPORTED_OPERATION');
  }
}
