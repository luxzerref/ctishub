import { hermesApi } from "@/modules/integrations/hermes/http";
import { listHermesVmAssets } from "@/modules/integrations/hermes/read";

export async function GET(request: Request) {
  return hermesApi(request, "vm-assets:read", "hermes.vm_assets.read", (context) =>
    listHermesVmAssets(context, new URL(request.url).searchParams),
  );
}
