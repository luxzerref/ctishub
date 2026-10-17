import { hermesApi } from "@/modules/integrations/hermes/http";
import { listHermesUpcomingActivities } from "@/modules/integrations/hermes/read";

export async function GET(request: Request) {
  return hermesApi(request, "activities:read", "hermes.activities.upcoming", (context) =>
    listHermesUpcomingActivities(context),
  );
}
