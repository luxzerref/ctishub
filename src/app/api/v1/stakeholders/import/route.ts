import { Prisma } from "@prisma/client";

import { requireServerPermission } from "@/modules/auth/authorization";
import {
  importStakeholders,
  previewStakeholderImport,
  StakeholderImportError,
} from "@/modules/stakeholders/import";
import { stakeholderApiError } from "@/modules/stakeholders/http";

const maximumUploadBytes = 2 * 1024 * 1024;

export async function POST(request: Request) {
  const authorization = await requireServerPermission("stakeholders:import");
  if (!authorization.ok) {
    return stakeholderApiError(
      authorization.status,
      authorization.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
      authorization.status === 401 ? "Authentication required." : "Permission denied.",
    );
  }

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > maximumUploadBytes + 64 * 1024) {
    return stakeholderApiError(413, "FILE_TOO_LARGE", "File exceeds the import size limit.");
  }

  try {
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return stakeholderApiError(400, "INVALID_MULTIPART", "Import request must contain a valid multipart form.");
    }
    const file = form.get("file");
    const dryRunValue = form.get("dry_run");
    if (!file || typeof file === "string" || !("arrayBuffer" in file)) {
      return stakeholderApiError(400, "FILE_REQUIRED", "Choose a CSV or XLSX file.");
    }
    if (dryRunValue !== "true" && dryRunValue !== "false") {
      return stakeholderApiError(400, "INVALID_DRY_RUN", "Import mode is invalid.");
    }
    if (file.size > maximumUploadBytes) {
      return stakeholderApiError(413, "FILE_TOO_LARGE", "File exceeds the import size limit.");
    }
    const bytes = Buffer.from(await file.arrayBuffer());
    if (dryRunValue === "true") {
      const result = await previewStakeholderImport(bytes, file.name);
      return Response.json({ data: { ...result, dry_run: true } });
    }
    const result = await importStakeholders(bytes, file.name, authorization.actor.id);
    return Response.json({ data: { ...result, dry_run: false } });
  } catch (error) {
    if (error instanceof StakeholderImportError) {
      return stakeholderApiError(error.status, error.code, "Import file could not be processed.");
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2034"].includes(error.code)) {
      return stakeholderApiError(409, "IMPORT_CONFLICT", "Data changed after preview; run preview again.");
    }
    console.error("Stakeholder import failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return stakeholderApiError(500, "INTERNAL_ERROR", "Stakeholders could not be imported.");
  }
}
