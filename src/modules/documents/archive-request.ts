/**
 * Keep a mandatory explicit expected_revision field for archive requests.
 *
 * JSON.stringify omits undefined properties. When a file is not registered
 * yet, omission fails strict API validation before the WebDAV MOVE begins.
 * null explicitly signals the safe, audited auto-registration path.
 */
export type ArchiveRequestFile = {
  name: string;
  fileId: string | null;
  etag: string | null;
  registry?: { revision: number } | null;
};

export function makeDocumentArchiveRequest(
  folderKey: string,
  file: ArchiveRequestFile,
  confirmation: "HAPUS",
) {
  return {
    folder_key: folderKey,
    file_name: file.name,
    file_id: file.fileId,
    etag: file.etag,
    expected_revision: file.registry?.revision ?? null,
    confirm: confirmation,
  };
}
