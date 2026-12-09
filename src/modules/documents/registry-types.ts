import type { DocumentFile } from "@/modules/documents/catalog";
import type { NdaValidityStatus, NdaValidityType } from "@/modules/stakeholders/nda-reminders";
import type { NdaAgreementStage, NdaSelectionStatus } from "@/modules/stakeholders/nda-selection";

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
  nda_agreements?: { id: string; stakeholder_id: string; nda_number: string; bssn_number: string | null; stakeholder_number: string | null; bssn_signer_name: string | null; bssn_signer_title: string | null; stakeholder_signer_name: string | null; stakeholder_signer_title: string | null; signed_at: string | null; effective_at: string | null; expires_at: string | null; validity_type: NdaValidityType; validity_status: NdaValidityStatus; validity_days: number | null; classification: string | null; notes?: string | null; agreement_stage?: NdaAgreementStage; selection_status?: NdaSelectionStatus }[];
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
