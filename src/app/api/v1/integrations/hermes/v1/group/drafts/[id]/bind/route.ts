import { authenticateHermesGroupClient } from '@/modules/integrations/hermes/gateway';
import { auditGroupEvent } from '@/modules/integrations/hermes/group-audit';
import { bindGroupDraft } from '@/modules/integrations/hermes/group-drafts';
import { handleHermesError } from '@/modules/integrations/hermes/http';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const identity = await authenticateHermesGroupClient(request);
    const text = await request.text();
    if (text.length > 512) throw new SyntaxError('Invalid body');
    const data = await bindGroupDraft(identity, (await context.params).id,
      identity.assertion.event_type, JSON.parse(text));
    await auditGroupEvent(identity, 'hermes.group.draft.bound', 'group_draft', (await context.params).id, 'succeeded');
    return Response.json({ data }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return handleHermesError(error, { action: 'hermes.group.draft.bind' });
  }
}
