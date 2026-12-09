import { NextResponse, type NextRequest } from "next/server";

import { requireServerPermission } from "@/modules/auth/authorization";
import { stakeholderApiError } from "@/modules/stakeholders/http";
import {
  createStakeholder,
  parseStakeholderMutation,
  StakeholderMutationError,
} from "@/modules/stakeholders/mutations";
import {
  listStakeholders,
  parseStakeholderListQuery,
  StakeholderQueryError,
} from "@/modules/stakeholders/read";

export async function GET(request: NextRequest) {
  try {
    const authorization = await requireServerPermission("stakeholders:read");
    if (!authorization.ok) {
      return stakeholderApiError(
        authorization.status,
        authorization.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
        authorization.status === 401 ? "Authentication required." : "Permission denied.",
      );
    }

    const query = parseStakeholderListQuery(request.nextUrl.searchParams);
    if (query.includeArchived) {
      const archiveAuthorization = await requireServerPermission("stakeholders:restore");
      if (!archiveAuthorization.ok) {
        return stakeholderApiError(
          archiveAuthorization.status,
          archiveAuthorization.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
          archiveAuthorization.status === 401 ? "Authentication required." : "Archived records are restricted.",
        );
      }
    }
    const [ndaAuthorization, ipAuthorization] = await Promise.all([
      requireServerPermission("stakeholder-nda:read"),
      requireServerPermission("stakeholder-ip:read"),
    ]);
    if (
      (ndaAuthorization.ok === false && ndaAuthorization.status === 401) ||
      (ipAuthorization.ok === false && ipAuthorization.status === 401)
    ) {
      return stakeholderApiError(401, "UNAUTHORIZED", "Authentication required.");
    }
    if ((query.ndaStatus || query.ndaValidity) && !ndaAuthorization.ok) {
      return stakeholderApiError(403, "FORBIDDEN", "NDA filter access is not allowed.");
    }

    return NextResponse.json(await listStakeholders(query, {
      nda: ndaAuthorization.ok,
      ip: ipAuthorization.ok,
    }));
  } catch (error) {
    if (error instanceof StakeholderQueryError) {
      return stakeholderApiError(400, "VALIDATION_ERROR", `Invalid ${error.field} query parameter.`);
    }
    console.error("Stakeholder list query failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return stakeholderApiError(500, "INTERNAL_ERROR", "Stakeholders could not be loaded.");
  }
}

export async function POST(request: Request) {
  const authorization = await requireServerPermission("stakeholders:create");
  if (!authorization.ok) {
    return stakeholderApiError(
      authorization.status,
      authorization.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
      authorization.status === 401 ? "Authentication required." : "Permission denied.",
    );
  }

  try {
    const input = parseStakeholderMutation(await request.json());
    const id = await createStakeholder(input, authorization.actor.id);
    return NextResponse.json({ data: { id } }, { status: 201 });
  } catch (error) {
    if (error instanceof StakeholderMutationError) {
      return stakeholderApiError(error.status, error.code, "Stakeholder data could not be saved.");
    }
    if (error instanceof SyntaxError) {
      return stakeholderApiError(400, "INVALID_BODY", "Request body must be valid JSON.");
    }
    console.error("Stakeholder create failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return stakeholderApiError(500, "INTERNAL_ERROR", "Stakeholder could not be created.");
  }
}
