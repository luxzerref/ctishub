import { hermesSessionApi } from "@/modules/integrations/hermes/http";
import { createLinkChallenge } from "@/modules/integrations/hermes/linking";

export async function POST(request: Request) {
  return hermesSessionApi(
    request,
    "integrations:hermes:link",
    "hermes.account_link.challenge",
    async (userId) => createLinkChallenge(userId),
  );
}
