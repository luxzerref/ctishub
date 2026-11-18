import { appendFileSync } from 'node:fs';
import { authenticateHermesGroupClient } from '@/modules/integrations/hermes/gateway';
import { auditGroupEvent } from '@/modules/integrations/hermes/group-audit';
import { createGroupDraft } from '@/modules/integrations/hermes/group-drafts';
import { handleHermesError } from '@/modules/integrations/hermes/http';

export async function POST(request: Request) {
  let diagStage = 'entry';
  try {
    if (Number(request.headers.get('content-length') ?? 0) > 4096) {
      return Response.json({ error: { code: 'INVALID_BODY' } }, { status: 400 });
    }
    diagStage = 'authentication';
    const context = await authenticateHermesGroupClient(request);
    diagStage = 'authenticated';
    const text = await request.text();
    if (text.length > 4096) return Response.json({ error: { code: 'INVALID_BODY' } }, { status: 400 });
    diagStage = 'create_draft';
    const data = await createGroupDraft(context, JSON.parse(text));
    diagStage = 'draft_created';
    diagStage = 'audit';
    await auditGroupEvent(context, 'hermes.group.draft.created', 'group_draft', data.draft_id, 'succeeded');
    return Response.json({ data }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    
try {
      const err = error as { name?: unknown; code?: unknown };
      appendFileSync(
        '/home/misp/.ctis-group-draft-diag.log',
        JSON.stringify({
          marker: 'CTIS_DRAFT_DIAG',
          time: new Date().toISOString(),
          stage: diagStage,
          errorName: typeof err?.name === 'string' ? err.name : 'Unknown',
          errorCode: typeof err?.code === 'string' ? err.code : 'N/A',
          errorMessage: error instanceof TypeError
            ? error.message.slice(0, 200)
            : undefined,
          errorFrame: error instanceof Error
            ? (error.stack ?? '').split('\\n')
                .find(line => line.includes('group-drafts') ||
                              line.includes('gateway.ts'))
                ?.trim().slice(0, 240)
            : undefined
        }) + '\\n',
        { mode: 0o600 }
      );
    } catch {}
    return handleHermesError(error, { action: 'hermes.group.draft.create' });
  }
}
