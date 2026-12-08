import type { DocumentFile } from "@/modules/documents/catalog";

export type DocumentRegistryStatus =
  "unregistered" | "unlinked" | "linked" | "changed" | "missing" | "archiving" | "unverified";

export type DocumentStakeholderLink = { id: string; name: string; code: string };
export type DocumentActivityLink = { id: string; title: string };

export type DocumentRegistrySummary = {
  id: string;
  title: string;
  reference_number: string | null;
  document_date: string | null;
  classification: string | null;
  notes: string | null;
  revision: number;
  stakeholders: DocumentStakeholderLink[];
  activities: DocumentActivityLink[];
  version_history?: { version_number: number; file_id: string | null; observed_at: string | null; size: number | null }[];
};

export type DocumentManagedFile = DocumentFile & {
  registry_status: DocumentRegistryStatus;
  registry: DocumentRegistrySummary | null;
};

export type DocumentRegistryInput = {
  folderKey: string;
  fileName: string;
  title: string;
  referenceNumber: string | null;
  documentDate: Date | null;
  classification: string | null;
  notes: string | null;
  stakeholderIds: string[];
  activityIds: string[];
  expectedRevision: number | null;
  expectedDocumentId?: string;
};
