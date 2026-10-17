import { HermesGatewayError } from "@/modules/integrations/hermes/gateway";
import { hermesApi } from "@/modules/integrations/hermes/http";
import { getHermesStakeholder } from "@/modules/integrations/hermes/read";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return hermesApi(request, "stakeholders:read", "hermes.stakeholders.read", async (actor) => {
    const stakeholder = await getHermesStakeholder(actor, id);
    if (!stakeholder) throw new HermesGatewayError(404, "NOT_FOUND");
    return stakeholder;
  });
}
