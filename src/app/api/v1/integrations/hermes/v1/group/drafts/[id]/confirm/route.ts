import { authenticateHermesGroupClient } from '@/modules/integrations/hermes/gateway';
import { confirmGroupDraft } from '@/modules/integrations/hermes/group-drafts';
import { handleHermesError } from '@/modules/integrations/hermes/http';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const identity = await authenticateHermesGroupClient(request);
    const data = await confirmGroupDraft(identity, (await context.params).id, identity.assertion);
    return Response.json({ data }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return handleHermesError(error, { action: 'hermes.group.draft.confirm' });
  }
}
