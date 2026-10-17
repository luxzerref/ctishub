import { hermesSessionReadApi } from "@/modules/integrations/hermes/http";
import { getHermesAccountLinkOverview } from "@/modules/integrations/hermes/linking";

export async function GET(request: Request) {
  return hermesSessionReadApi(
    request,
    "integrations:hermes:link",
    "hermes.account_link.overview",
    (userId) => getHermesAccountLinkOverview(userId),
  );
}
