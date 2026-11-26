/** Browser-safe contracts for update-only stakeholder XLSX import/export. */
export const BULK_UPDATE_MAX_ROWS = 250;
export const BULK_UPDATE_MAX_BYTES = 2 * 1024 * 1024;
export const BULK_UPDATE_CLEAR = "__CLEAR__";
export const bulkUpdateHeaders = [
  "stakeholder_id", "code", "version", "name", "legal_name", "sector_code",
  "stakeholder_type", "ownership_type", "industry_subsector",
  "parent_stakeholder_code", "pic_name", "status", "submitted_at",
  "implemented_at", "notes", "pembina_sektor",
  "primary_contact", "email", "phone", "website", "labeling_ctis",
] as const;

export type BulkUpdateEditableColumn = Exclude<
  (typeof bulkUpdateHeaders)[number], "stakeholder_id" | "code" | "version"
>;
export type BulkUpdateRow = {
  row: number;
  code: string;
  name: string;
  status: "changed" | "unchanged" | "invalid";
  changes: Array<{ field: BulkUpdateEditableColumn; from: string; to: string }>;
  errors: string[];
};
export type BulkUpdatePreview = {
  rows: BulkUpdateRow[];
  changed: number;
  unchanged: number;
  invalid: number;
  file_hash: string;
};
