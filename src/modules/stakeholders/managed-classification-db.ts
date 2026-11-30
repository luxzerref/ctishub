import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { ClassificationCatalog } from "@/modules/stakeholders/managed-classification";

export async function loadClassificationCatalog(client: Pick<Prisma.TransactionClient, "referenceOption"> = prisma): Promise<ClassificationCatalog> {
  const rows = await client.referenceOption.findMany({
    where: { category: { in: ["sector_supervisor", "ctis_label"] } },
    select: { id: true, category: true, code: true, label: true, isActive: true, importAlias: true, importAliases: { select: { alias: true } }, badgeTone: true, supervisorOption: { select: { code: true } } },
    orderBy: [{ label: "asc" }, { code: "asc" }],
  });
  return {
    supervisors: rows.filter(row => row.category === "sector_supervisor"),
    labels: rows.filter(row => row.category === "ctis_label"),
  };
}
