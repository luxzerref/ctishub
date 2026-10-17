import { hermesApi } from "@/modules/integrations/hermes/http";
import { listHermesStakeholders } from "@/modules/integrations/hermes/read";

export async function GET(request: Request) {
  return hermesApi(request, "stakeholders:read", "hermes.stakeholders.read", (context) =>
    listHermesStakeholders(context, new URL(request.url).searchParams),
  );
}
