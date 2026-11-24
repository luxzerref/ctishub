import { prisma } from "@/lib/prisma";
import { documentGroups } from "@/modules/documents/catalog";

export type StakeholderLinkedDocument = {
  id: string;
  title: string;
  folder_key: string;
  folder_label: string;
  file_name: string;
  reference_number: string | null;
  document_date: string | null;
  classification: string | null;
};

export async function getStakeholderLinkedDocuments(
  stakeholderId: string,
  allowedFolderKeys: string[],
): Promise<StakeholderLinkedDocument[] | null> {
  const exists = await prisma.stakeholder.findUnique({
    where: { id: stakeholderId },
    select: { id: true },
  });
  if (!exists) return null;
  if (!allowedFolderKeys.length) return [];
  const docs = await prisma.document.findMany({
    where: {
      archivedAt: null,
      archivePendingAt: null,
      folderKey: { in: allowedFolderKeys },
      stakeholders: { some: { stakeholderId } },
    },
    select: {
      id: true, title: true, folderKey: true, fileName: true,
      referenceNumber: true, documentDate: true, classification: true,
    },
    orderBy: [{ documentDate: "desc" }, { title: "asc" }],
    take: 250,
  });
  const labels = new Map(documentGroups.flatMap(group => group.folders.map(folder => [
    folder.key, group.label + " / " + folder.label,
  ] as const)));
  return docs.map(doc => ({
    id: doc.id,
    title: doc.title,
    folder_key: doc.folderKey,
    folder_label: labels.get(doc.folderKey) ?? "Dokumen",
    file_name: doc.fileName,
    reference_number: doc.referenceNumber,
    document_date: doc.documentDate?.toISOString().slice(0, 10) ?? null,
    classification: doc.classification,
  }));
}
