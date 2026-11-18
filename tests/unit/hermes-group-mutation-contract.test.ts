import { describe, expect, it, vi } from 'vitest';

vi.mock('@/modules/integrations/hermes/gateway', () => {
  class HermesGatewayError extends Error {
    constructor(_status: number, code: string) {
      super(code);
      this.name = 'HermesGatewayError';
    }
  }

  return { HermesGatewayError };
});
import { parseGroupMutation } from '@/modules/integrations/hermes/group-mutation-contract';

const createStakeholder = () => ({
  resource: 'stakeholder', operation: 'create',
  payload: { code: 'ABC123', name: 'Contoh Lembaga', status: 'active' },
});

describe('B3 group metadata mutation contract', () => {
  it('allows safe stakeholder creation', () => {
    expect(parseGroupMutation(createStakeholder()).payload.name).toBe('Contoh Lembaga');
  });
  it('blocks credentials in payload', () => {
    expect(() => parseGroupMutation({ ...createStakeholder(), payload: { ...createStakeholder().payload, password: 'xyz' } })).toThrow();
  });
  it('blocks email and private contact details', () => {
    expect(() => parseGroupMutation({ ...createStakeholder(), payload: { ...createStakeholder().payload, email: 'someone@example.test' } })).toThrow();
  });
  it('does not accept NDA resources', () => {
    expect(() => parseGroupMutation({ resource: 'nda', operation: 'create', payload: {} })).toThrow('UNSUPPORTED_OPERATION');
  });
  it('does not accept unbacked finance resources', () => {
    expect(() => parseGroupMutation({ resource: 'finance', operation: 'create', payload: {} })).toThrow();
  });
  it('rejects arbitrary activity status', () => {
    expect(() => parseGroupMutation({ resource: 'activity', operation: 'update', target_id: 'abc123', payload: { status: 'EXECUTING_SHELL' } })).toThrow();
  });
  it('rejects delete as hard delete', () => {
    expect(() => parseGroupMutation({ ...createStakeholder(), operation: 'delete' })).toThrow('UNSUPPORTED_OPERATION');
  });
  it('requires an ID to update', () => {
    expect(() => parseGroupMutation({ resource: 'stakeholder', operation: 'update', payload: { name: 'X' } })).toThrow();
  });
  it('requires empty payload to archive', () => {
    expect(() => parseGroupMutation({ resource: 'vm_asset', operation: 'archive', target_id: 'xyz', payload: { name: 'X' } })).toThrow();
  });
  it('rejects unknown root fields', () => {
    expect(() => parseGroupMutation({ ...createStakeholder(), command: 'rm -rf /' })).toThrow();
  });
  it('rejects reversed activity date on creation', () => {
    expect(() => parseGroupMutation({
      resource: 'activity', operation: 'create', payload: {
        title: 'Meeting', activity_type: 'RAPAT_KOORDINASI',
        starts_at: '2026-10-25T12:00:00Z', ends_at: '2026-10-25T09:00:00Z',
        pic_name: 'Operator', method: 'ONLINE', status: 'SCHEDULED',
      },
    })).toThrow();
  });
});
