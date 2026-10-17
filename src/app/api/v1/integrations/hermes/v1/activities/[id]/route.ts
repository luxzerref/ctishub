import { HermesGatewayError } from "@/modules/integrations/hermes/gateway";
import { hermesApi } from "@/modules/integrations/hermes/http";
import { getHermesActivity } from "@/modules/integrations/hermes/read";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return hermesApi(request, "activities:read", "hermes.activities.read", async (actor) => {
    const activity = await getHermesActivity(actor, id);
    if (!activity) throw new HermesGatewayError(404, "NOT_FOUND");
    return activity;
  });
}
