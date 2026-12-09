export type DocumentCandidate = {
  document_id: string | null;
  expected_revision: number | null;
  folder_key: string;
  file_name: string;
  title: string;
  reference_number: string | null;
  document_date: string | null;
  file_id: string | null;
  etag: string | null;
  linked_count: number;
  already_linked: boolean;
  blocked_reason: string | null;
};

export type AttachDocumentInput = {
  documentId: string | null;
  expectedRevision: number | null;
  folderKey: string;
  fileName: string;
  fileId: string;
  etag: string;
};

export type AttachDocumentResult = {
  id: string;
  revision: number;
  created: boolean;
  already_linked: boolean;
};
