import { authenticateHermesClient } from "@/modules/integrations/hermes/gateway";
import { handleHermesError } from "@/modules/integrations/hermes/http";
import { getTelegramLinkStatus } from "@/modules/integrations/hermes/linking";

export async function GET(request: Request) {
  let authenticated: Awaited<ReturnType<typeof authenticateHermesClient>> | undefined;
  try {
    authenticated = await authenticateHermesClient(request);
    const data = await getTelegramLinkStatus(authenticated);
    return Response.json({ data }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleHermesError(error, {
      requestId: authenticated?.requestId,
      clientId: authenticated?.client.id,
      action: "hermes.account_link.status",
    });
  }
}
