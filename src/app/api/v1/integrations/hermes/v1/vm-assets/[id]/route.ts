import { HermesGatewayError } from "@/modules/integrations/hermes/gateway";
import { hermesApi } from "@/modules/integrations/hermes/http";
import { getHermesVmAsset } from "@/modules/integrations/hermes/read";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return hermesApi(request, "vm-assets:read", "hermes.vm_assets.read", async (actor) => {
    const asset = await getHermesVmAsset(actor, id);
    if (!asset) throw new HermesGatewayError(404, "NOT_FOUND");
    return asset;
  });
}
