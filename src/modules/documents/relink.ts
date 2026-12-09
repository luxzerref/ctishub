import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { documentGroups, resolveDocumentFolder, type DocumentFile } from "@/modules/documents/catalog";
import { listDocumentsFromNextcloud } from "@/modules/documents/nextcloud";

export type RelinkErrorCode =
  "INVALID_REQUEST" | "NOT_REGISTERED" | "NOT_MISSING" | "FILE_ID_UNAVAILABLE" |
  "NO_MATCH" | "CANDIDATE_CHANGED" | "DESTINATION_IN_USE" |
  "REVISION_CONFLICT" | "LISTING_INCOMPLETE" | "AMBIGUOUS_MATCH" | "NDA_LINK_REQUIRED";

export class DocumentRelinkError extends Error {
  constructor(
    readonly status: 400 | 404 | 409 | 502,
    readonly code: RelinkErrorCode,
  ) {
    super(code);
    this.name = "DocumentRelinkError";
  }
}

export type RelinkCandidate = {
  folder_key: string;
  folder_label: string;
  file_name: string;
  file_id: string;
  etag: string;
  size: number | null;
  modified_at: string | null;
};

export type RelinkSearchResult = {
  document: {
    id: string;
    title: string;
    folder_key: string;
    file_name: string;
    revision: number;
  };
  candidates: RelinkCandidate[];
  folders_scanned: number;
};

/** Strict lookup prevents a partial 500-item directory result from proving absence. */
function assertComplete(files: DocumentFile[]): void {
  if (files.length >= 500) throw new DocumentRelinkError(409, "LISTING_INCOMPLETE");
}

/** Match provider identity, never a filename resemblance or a guessed new owner. */
export function exactProviderCandidates(
  files: DocumentFile[],
  providerFileId: string,
  folderKey: string,
): RelinkCandidate[] {
  const folder = resolveDocumentFolder(folderKey);
  if (!folder) throw new DocumentRelinkError(400, "INVALID_REQUEST");
  assertComplete(files);
  return files
    .filter(file =>
      file.kind === "file" &&
      file.fileId === providerFileId &&
      !!file.etag &&
      /^[0-9]{1,32}$/.test(file.fileId ?? "") &&
      isSafeRelinkFileName(file.name),
    )
    .map(file => ({
      folder_key: folderKey,
      folder_label: folder.groupLabel + " / " + folder.label,
      file_name: file.name,
      file_id: file.fileId!,
      etag: file.etag!,
      size: file.size,
      modified_at: file.modifiedAt,
    }));
}

export function isSafeRelinkFileName(name: string): boolean {
  return name.length > 0 && name.length <= 240 &&
    name === name.normalize("NFC") && !name.startsWith(".") &&
    !name.includes("/") && !name.includes("\\") &&
    !/[\u0000-\u001f\u007f%]/u.test(name) &&
    /\.(pdf|docx|xlsx|pptx)$/i.test(name);
}

export function allDocumentFolderKeys(): string[] {
  return documentGroups.flatMap(group => group.folders.map(folder => folder.key));
}

export async function findDocumentRelinkCandidates(
  documentId: string,
  readableFolderKeys: string[],
): Promise<RelinkSearchResult> {
  const document = await prisma.document.findUnique({
    where: { id: documentId },
    select: {
      id: true, title: true, folderKey: true, fileName: true,
      providerFileId: true, revision: true, archivedAt: true, archivePendingAt: true,
    },
  });
  if (!document || !resolveDocumentFolder(document.folderKey) || document.archivedAt || document.archivePendingAt) {
    throw new DocumentRelinkError(404, "NOT_REGISTERED");
  }
  if (!document.providerFileId || !/^[0-9]{1,32}$/.test(document.providerFileId)) {
    throw new DocumentRelinkError(409, "FILE_ID_UNAVAILABLE");
  }
  if (!readableFolderKeys.includes(document.folderKey)) {
    throw new DocumentRelinkError(400, "INVALID_REQUEST");
  }

  const sourceFiles = await listDocumentsFromNextcloud(document.folderKey);
  assertComplete(sourceFiles);
  const sourceOccupant = sourceFiles.find(file => file.name === document.fileName);
  if (sourceOccupant && (sourceOccupant.kind !== "file" ||
      !/^\d{1,32}$/.test(sourceOccupant.fileId ?? "") || sourceOccupant.fileId === document.providerFileId)) {
    throw new DocumentRelinkError(409, "NOT_MISSING");
  }

  const candidates = exactProviderCandidates(sourceFiles, document.providerFileId, document.folderKey)
    .filter(item => item.file_name !== document.fileName);
  // Do not blindly crawl a public WebDAV path: restrict to CTIS 12 known folders
  // which the current actor was granted permission to read.
  const otherFolders = [...new Set(readableFolderKeys)]
    .filter(key => key !== document.folderKey && resolveDocumentFolder(key));
  // Limit provider fan-out to 3 folders at a time.
  for (let i = 0; i < otherFolders.length; i += 3) {
    const batch = otherFolders.slice(i, i + 3);
    const scanned = await Promise.all(batch.map(async folderKey =>
      exactProviderCandidates(
        await listDocumentsFromNextcloud(folderKey),
        document.providerFileId!,
        folderKey,
      )));
    candidates.push(...scanned.flat());
  }
  // The same provider identity should not appear at multiple locations.
  if (candidates.length > 1) throw new DocumentRelinkError(409, "AMBIGUOUS_MATCH");

  return {
    document: {
      id: document.id,
      title: document.title,
      folder_key: document.folderKey,
      file_name: document.fileName,
      revision: document.revision,
    },
    candidates,
    folders_scanned: otherFolders.length + 1,
  };
}

export type RelinkInput = {
  documentId: string;
  expectedRevision: number;
  candidateFolderKey: string;
  candidateFileName: string;
  candidateFileId: string;
  candidateEtag: string;
};

export function parseRelinkInput(value: unknown): RelinkInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new DocumentRelinkError(400, "INVALID_REQUEST");
  }
  const obj = value as Record<string, unknown>;
  const allowed = [
    "document_id", "expected_revision", "candidate_folder_key",
    "candidate_file_name", "candidate_file_id", "candidate_etag",
  ];
  const id = obj.document_id;
  const rev = obj.expected_revision;
  const folder = obj.candidate_folder_key;
  const name = obj.candidate_file_name;
  const fileId = obj.candidate_file_id;
  const etag = obj.candidate_etag;
  if (Object.keys(obj).some(key => !allowed.includes(key)) ||
      typeof id !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(id) ||
      typeof rev !== "number" || !Number.isSafeInteger(rev) || rev < 1 || rev > 1_000_000 ||
      typeof folder !== "string" || !resolveDocumentFolder(folder) ||
      typeof name !== "string" || !isSafeRelinkFileName(name) ||
      typeof fileId !== "string" || !/^[0-9]{1,32}$/.test(fileId) ||
      typeof etag !== "string" || etag.length < 1 || etag.length > 256 ||
      /[\u0000-\u001f\u007f]/u.test(etag)) {
    throw new DocumentRelinkError(400, "INVALID_REQUEST");
  }
  return {
    documentId: id, expectedRevision: rev,
    candidateFolderKey: folder, candidateFileName: name,
    candidateFileId: fileId, candidateEtag: etag,
  };
}

/**
 * Confirm live file-id and ETag, then atomically update the existing document.
 * Neither Nextcloud nor document_versions or stakeholder/activity join rows
 * are mutated. The old ETag remains the baseline; a changed file requires review.
 */
export async function relinkDocument(
  input: RelinkInput,
  actorId: string,
): Promise<{ id: string; revision: number; folder_key: string; file_name: string }> {
  const source = await prisma.document.findUnique({
    where: { id: input.documentId },
    select: {
      id: true, folderKey: true, fileName: true, providerFileId: true,
      providerEtag: true, revision: true, archivedAt: true, archivePendingAt: true,
    },
  });
  if (!source || source.archivedAt || source.archivePendingAt ||
      !resolveDocumentFolder(source.folderKey)) {
    throw new DocumentRelinkError(404, "NOT_REGISTERED");
  }
  if (source.revision !== input.expectedRevision) {
    throw new DocumentRelinkError(409, "REVISION_CONFLICT");
  }
  if (!source.providerFileId || source.providerFileId !== input.candidateFileId) {
    throw new DocumentRelinkError(409, "CANDIDATE_CHANGED");
  }

  const sourceFiles = await listDocumentsFromNextcloud(source.folderKey);
  const targetFiles = source.folderKey === input.candidateFolderKey
    ? sourceFiles
    : await listDocumentsFromNextcloud(input.candidateFolderKey);
  assertComplete(sourceFiles);
  assertComplete(targetFiles);
  const sourceOccupant = sourceFiles.find(file => file.name === source.fileName);
  if (sourceOccupant && (sourceOccupant.kind !== "file" ||
      !/^\d{1,32}$/.test(sourceOccupant.fileId ?? "") || sourceOccupant.fileId === source.providerFileId)) {
    throw new DocumentRelinkError(409, "NOT_MISSING");
  }
  const observedFiles = source.folderKey === input.candidateFolderKey ? sourceFiles : [...sourceFiles, ...targetFiles];
  if (observedFiles.filter(file => file.fileId === source.providerFileId).length > 1) {
    throw new DocumentRelinkError(409, "AMBIGUOUS_MATCH");
  }
  const match = targetFiles.find(file =>
    file.kind === "file" && file.name === input.candidateFileName &&
    file.fileId === source.providerFileId && file.etag === input.candidateEtag,
  );
  if (!match) throw new DocumentRelinkError(409, "CANDIDATE_CHANGED");
  if (source.folderKey === input.candidateFolderKey && source.fileName === input.candidateFileName) {
    throw new DocumentRelinkError(409, "NOT_MISSING");
  }

  return prisma.$transaction(async tx => {
    if (source.folderKey === "nda-pks" && input.candidateFolderKey !== "nda-pks" &&
        await tx.stakeholderNda.count({ where: { documentId: source.id } })) {
      throw new DocumentRelinkError(409, "NDA_LINK_REQUIRED");
    }
    const duplicate = await tx.document.findUnique({
      where: {
        folderKey_fileName: {
          folderKey: input.candidateFolderKey,
          fileName: input.candidateFileName,
        },
      },
      select: { id: true },
    });
    if (duplicate && duplicate.id !== source.id) {
      throw new DocumentRelinkError(409, "DESTINATION_IN_USE");
    }
    const updated = await tx.document.updateMany({
      where: {
        id: source.id, folderKey: source.folderKey, fileName: source.fileName,
        providerFileId: source.providerFileId, revision: source.revision,
        archivedAt: null, archivePendingAt: null,
      },
      data: {
        folderKey: input.candidateFolderKey,
        fileName: input.candidateFileName,
        revision: { increment: 1 },
      },
    });
    if (updated.count !== 1) throw new DocumentRelinkError(409, "REVISION_CONFLICT");
    if (process.env.CTIS_DOCUMENT_INDEX_ENABLED === "true") {
      await tx.nextcloudFileIndex.deleteMany({ where: {
        folderKey: source.folderKey, fileName: source.fileName, providerFileId: source.providerFileId,
      } });
      if (sourceOccupant) {
        const sourceKey = { folderKey: source.folderKey, fileName: source.fileName };
        const current = { kind: "file", providerFileId: sourceOccupant.fileId, providerEtag: sourceOccupant.etag,
          sizeBytes: sourceOccupant.size === null ? null : BigInt(sourceOccupant.size), mimeType: sourceOccupant.mimeType,
          modifiedAt: sourceOccupant.modifiedAt ? new Date(sourceOccupant.modifiedAt) : null, lastSeenAt: new Date() };
        await tx.nextcloudFileIndex.upsert({ where: { folderKey_fileName: sourceKey },
          create: { ...sourceKey, ...current }, update: current });
      }
      const key = { folderKey: input.candidateFolderKey, fileName: input.candidateFileName };
      const observed = { kind: "file", providerFileId: match.fileId, providerEtag: match.etag,
        sizeBytes: match.size === null ? null : BigInt(match.size), mimeType: match.mimeType,
        modifiedAt: match.modifiedAt ? new Date(match.modifiedAt) : null, lastSeenAt: new Date() };
      await tx.nextcloudFileIndex.upsert({ where: { folderKey_fileName: key },
        create: { ...key, ...observed }, update: observed });
    }
    await tx.auditLog.create({
      data: {
        actorId, action: "document.registry.relinked",
        entityType: "document", entityId: source.id,
        details: {
          reason: "provider_file_id_match",
          old_folder_key: source.folderKey,
          old_file_name: source.fileName,
          new_folder_key: input.candidateFolderKey,
          new_file_name: input.candidateFileName,
          provider_file_id: source.providerFileId,
          old_etag: source.providerEtag,
          observed_etag: match.etag,
          requires_version_review: source.providerEtag !== match.etag,
          revision_before: source.revision,
          revision_after: source.revision + 1,
        },
      },
    });
    return {
      id: source.id,
      revision: source.revision + 1,
      folder_key: input.candidateFolderKey,
      file_name: input.candidateFileName,
    };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
