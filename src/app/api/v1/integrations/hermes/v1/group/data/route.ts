import { authenticateHermesGroupClient } from '@/modules/integrations/hermes/gateway';
import { auditGroupEvent } from '@/modules/integrations/hermes/group-audit';
import { readGroupData } from '@/modules/integrations/hermes/group-data';
import { handleHermesError } from '@/modules/integrations/hermes/http';

export async function GET(request: Request) {
  try {
    // Checks client credential, signed assertion, group membership, and one-time JTI.
    const context = await authenticateHermesGroupClient(request);
    const data = await readGroupData(new URL(request.url));
    await auditGroupEvent(context, 'hermes.group.data.read', String(new URL(request.url).searchParams.get('resource')), 'list', 'succeeded');
    return Response.json({ data, request_id: context.requestId }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return handleHermesError(error, { action: 'hermes.group.data' });
  }
}
