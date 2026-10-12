/** DESIGN EXAMPLE ONLY: no live requests or stored credentials. */
export type ProviderKey = 'opencti' | 'misp' | 'telegram' | 'discord' | 'grafana' | (string & {});
export type HealthState = 'DISABLED' | 'CONFIG_REQUIRED' | 'READY' | 'DEGRADED' | 'ERROR';
export type ConnectorMode = 'read_only' | 'notify' | 'write_back';
export type SafeHealth = { provider: ProviderKey; state: HealthState; checkedAt: string | null; reasonCode?: string };

export type ConnectionContext = Readonly<{
  connectionId: string;
  provider: ProviderKey;
  secretRef: string;                 // Resolve ONLY inside an authorized server-side worker.
  correlationId: string;
  timeoutMs: number;
  // Never pass raw cookies/user tokens via integration events.
}>;
export type PullCursor = { cursor?: string; limit: number };
export type PullResult = {
  nextCursor?: string;
  itemReferences: Array<{ externalId: string; externalType: string; modifiedAt?: string }>;
};
export type NotificationEnvelope = Readonly<{
  eventId: string;
  schemaVersion: 1;
  eventType: string;
  message: string;                   // Already redacted/approved for this destination.
  routeId: string;
  idempotencyKey: string;
}>;
export type DeliveryResult = { providerMessageId?: string; deliveredAt: string };

export interface BaseAdapter {
  readonly key: ProviderKey;
  readonly mode: ConnectorMode;
  checkHealth(ctx: ConnectionContext): Promise<SafeHealth>;
}
export interface PullAdapter extends BaseAdapter {
  readonly mode: 'read_only';
  pull(ctx: ConnectionContext, page: PullCursor): Promise<PullResult>;
}
export interface NotifyAdapter extends BaseAdapter {
  readonly mode: 'notify';
  send(ctx: ConnectionContext, message: NotificationEnvelope): Promise<DeliveryResult>;
}

export type ProviderAdapter = PullAdapter | NotifyAdapter | BaseAdapter;

// Future write-back operations require a separately reviewed approval command
// and must never be inferred from a generic "send" method.
