import { authenticateHermesClient } from "@/modules/integrations/hermes/gateway";
import { handleHermesError } from "@/modules/integrations/hermes/http";
import { completeLinkChallenge } from "@/modules/integrations/hermes/linking";

export async function POST(request: Request) {
  let authenticated: Awaited<ReturnType<typeof authenticateHermesClient>> | undefined;
  try {
    authenticated = await authenticateHermesClient(request);
    const result = await completeLinkChallenge(authenticated);
    return Response.json({ data: result }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleHermesError(error, {
      requestId: authenticated?.requestId,
      clientId: authenticated?.client.id,
      action: "hermes.account_link.complete",
    });
  }
}
