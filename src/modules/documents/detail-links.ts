/** Route-only locator. File bytes always go through the permission-checked CTIS API. */
export function registeredDocumentDetailHref(id: string): string {
  return "/documents/detail?document=" + encodeURIComponent(id);
}

export function documentDetailHref(folderKey: string, fileName: string, documentId?: string): string {
  if (documentId) return registeredDocumentDetailHref(documentId);
  return "/documents/detail?folder=" + encodeURIComponent(folderKey) +
    "&file=" + encodeURIComponent(fileName);
}
