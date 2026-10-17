import { hermesApi, hermesApiError } from "@/modules/integrations/hermes/http";
import { getMutationDraft } from "@/modules/integrations/hermes/drafts";

export async function GET(request: Request, route: { params: Promise<{ id: string }> }) {
  const { id } = await route.params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) {
    return hermesApiError(400, "INVALID_FIELD");
  }
  return hermesApi(request, "integrations:hermes:drafts:read", "hermes.mutation.draft_preview", (context) =>
    getMutationDraft(context, id),
  );
}
