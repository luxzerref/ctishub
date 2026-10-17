import { hermesApi } from "@/modules/integrations/hermes/http";
import { listHermesActivities } from "@/modules/integrations/hermes/read";

export async function GET(request: Request) {
  return hermesApi(request, "activities:read", "hermes.activities.read", (context) =>
    listHermesActivities(context, new URL(request.url).searchParams),
  );
}
