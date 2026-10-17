import { hermesApi } from "@/modules/integrations/hermes/http";
import { getHermesDashboard } from "@/modules/integrations/hermes/read";

export async function GET(request: Request) {
  return hermesApi(request, "dashboard:read", "hermes.dashboard.read", (context) =>
    getHermesDashboard(context, new URL(request.url).searchParams),
  );
}
