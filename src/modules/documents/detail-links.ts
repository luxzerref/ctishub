/** Route-only locator. File bytes always go through the permission-checked CTIS API. */
export function documentDetailHref(folderKey: string, fileName: string): string {
  return "/documents/detail?folder=" + encodeURIComponent(folderKey) +
    "&file=" + encodeURIComponent(fileName);
}
