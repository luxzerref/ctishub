import { HermesGatewayError } from "@/modules/integrations/hermes/gateway";
import { handleHermesError, hermesSessionApi } from "@/modules/integrations/hermes/http";
import { approveLinkChallenge } from "@/modules/integrations/hermes/linking";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) {
    return handleHermesError(new HermesGatewayError(400, "INVALID_FIELD"), { action: "hermes.account_link.approve" });
  }
  return hermesSessionApi(request, "integrations:hermes:link", "hermes.account_link.approve", (userId) =>
    approveLinkChallenge(id, userId),
  );
}
