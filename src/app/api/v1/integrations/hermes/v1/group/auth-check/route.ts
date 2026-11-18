import { authenticateHermesGroupClient } from
  "@/modules/integrations/hermes/gateway";

import { handleHermesError } from
  "@/modules/integrations/hermes/http";

export async function POST(request: Request) {
  try {
    const authenticated = await authenticateHermesGroupClient(request);

    return Response.json(
      {
        data: {
          authorized: true,
          telegram_user_id: authenticated.actor.telegramUserId,
          telegram_chat_id: authenticated.actor.telegramChatId,
          request_id: authenticated.requestId,
        },
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (error) {
    return handleHermesError(error, {
      action: "hermes.group.auth_check",
    });
  }
}
