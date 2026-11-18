/** Strict allowlist of public metadata that can be edited through a Telegram group.
 * Contacts, credentials, NDA content, money, admins and internal notes are NEVER mutable here.
 */
import { HermesGatewayError } from '@/modules/integrations/hermes/gateway';
import { stakeholderStatuses } from '@/modules/stakeholders/contract';
import { activityTypes, activityMethods, activityStatuses } from '@/modules/activities/contract';

export type GroupResource = 'stakeholder' | 'activity' | 'vm_asset';
export type GroupOperation = 'create' | 'update' | 'archive' | 'restore';
export type GroupMutation = { resource: GroupResource; operation: GroupOperation; targetId: string | null; payload: Record<string, string> };
const RESOURCE_FIELDS: Record<GroupResource, ReadonlySet<string>> = {
  stakeholder: new Set(['code', 'name', 'status']),
  activity: new Set(['title', 'activity_type', 'starts_at', 'ends_at', 'pic_name', 'method', 'status']),
  vm_asset: new Set(['asset_code', 'name', 'environment']),
};
const REQUIRED: Record<GroupResource, string[]> = {
  stakeholder: ['code', 'name', 'status'],
  activity: ['title', 'activity_type', 'starts_at', 'ends_at', 'pic_name', 'method', 'status'],
  vm_asset: ['asset_code', 'name'],
};
function fail(): never { throw new HermesGatewayError(400, 'INVALID_FIELD'); }
function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
const ID = /^[A-Za-z0-9_-]{1,64}$/;

export function parseGroupMutation(value: unknown): GroupMutation {
  if (!record(value)) throw new HermesGatewayError(400, 'INVALID_BODY');
  if (Object.keys(value).some(k => !['resource', 'operation', 'target_id', 'payload'].includes(k))) fail();
  const resource = value.resource;
  const operation = value.operation;
  if (resource !== 'stakeholder' && resource !== 'activity' && resource !== 'vm_asset') {
    throw new HermesGatewayError(400, 'UNSUPPORTED_OPERATION');
  }
  if (operation !== 'create' && operation !== 'update' && operation !== 'archive' && operation !== 'restore') {
    throw new HermesGatewayError(400, 'UNSUPPORTED_OPERATION');
  }
  if (!record(value.payload)) fail();
  const payload: Record<string, string> = {};
  for (const [field, item] of Object.entries(value.payload)) {
    if (!RESOURCE_FIELDS[resource].has(field) || typeof item !== 'string' || !item.trim() || item.length > 180) fail();
    payload[field] = item.trim();
  }
  if (operation === 'create' && REQUIRED[resource].some(field => !payload[field])) fail();
  if (operation === 'update' && Object.keys(payload).length === 0) fail();
  if ((operation === 'archive' || operation === 'restore') && Object.keys(payload).length !== 0) fail();
  const targetId = typeof value.target_id === 'string' && ID.test(value.target_id) ? value.target_id : null;
  if ((operation !== 'create' && !targetId) || (operation === 'create' && value.target_id !== undefined && value.target_id !== null)) fail();
  if ('code' in payload && !/^[A-Za-z0-9][A-Za-z0-9_-]{1,63}$/.test(payload.code)) fail();
  if ('asset_code' in payload && !/^[A-Za-z0-9][A-Za-z0-9_-]{1,63}$/.test(payload.asset_code)) fail();
  if ('status' in payload) {
    if (resource === 'stakeholder' && !stakeholderStatuses.some(x => x === payload.status)) fail();
    if (resource === 'activity' && !activityStatuses.some(x => x === payload.status)) fail();
  }
  if (resource === 'activity') {
    if ('activity_type' in payload && !activityTypes.some(x => x === payload.activity_type)) fail();
    if ('method' in payload && !activityMethods.some(x => x === payload.method)) fail();
    for (const field of ['starts_at', 'ends_at']) {
      if (field in payload && (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(payload[field]) || Number.isNaN(Date.parse(payload[field])))) fail();
    }
    if (operation === 'create' && new Date(payload.ends_at) <= new Date(payload.starts_at)) fail();
  }
  return { resource, operation, targetId, payload };
}
