import { authenticateHermesClient, HermesGatewayError } from "@/modules/integrations/hermes/gateway";
import { handleHermesError, readHermesJson } from "@/modules/integrations/hermes/http";
import { authorizeHermesRequest } from "@/modules/integrations/hermes/gateway";
import { createMutationDraft } from "@/modules/integrations/hermes/drafts";

export async function POST(request: Request) {
  let client: Awaited<ReturnType<typeof authenticateHermesClient>> | undefined;
  let context: Awaited<ReturnType<typeof authorizeHermesRequest>> | undefined;
  try {
    const body = await readHermesJson(request);
    context = await authorizeHermesRequest(request, "integrations:hermes:mutate");
    const response = await createMutationDraft(context, body, request.headers.get("idempotency-key"));
    return Response.json({ data: response }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (!context) {
      try {
        client = await authenticateHermesClient(request);
      } catch {
        if (!(error instanceof HermesGatewayError)) {
          return handleHermesError(error, { action: "hermes.mutation.draft_create" });
        }
      }
    }
    return handleHermesError(error, {
      requestId: context?.requestId ?? client?.requestId,
      clientId: context?.client.id ?? client?.client.id,
      actorId: context?.actor.id,
      action: "hermes.mutation.draft_create",
      context,
    });
  }
}
