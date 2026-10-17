import { hermesApi, hermesApiError } from "@/modules/integrations/hermes/http";
import { confirmMutationDraft } from "@/modules/integrations/hermes/drafts";

export async function POST(request: Request, route: { params: Promise<{ id: string }> }) {
  const { id } = await route.params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) {
    return hermesApiError(400, "INVALID_FIELD");
  }
  return hermesApi(request, "integrations:hermes:mutate", "hermes.mutation.confirm", (context) =>
    confirmMutationDraft(context, id, request.headers.get("idempotency-key")),
  );
}
