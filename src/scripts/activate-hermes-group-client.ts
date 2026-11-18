/** Activate ONLY a pre-provisioned, exact-scope B3 client in local demo DB. */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import nextEnv from '@next/env';

const ID = 'ctis-hermes-group-v01';
const ISSUER = 'hermes-telegram-group-v01';
const SCOPE = 'integrations:hermes:group:access';
async function main() {
  const mode = process.argv[2];
  if (process.argv.length !== 3 || !['--check', '--activate', '--deactivate'].includes(mode)) throw new Error('Use --check|--activate|--deactivate');
  if (process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'test') throw new Error('Operator terminal only');
  nextEnv.loadEnvConfig(process.cwd());
  const dbUrl = new URL(process.env.DATABASE_URL ?? '');
  if (!['postgresql:', 'postgres:'].includes(dbUrl.protocol) ||
      !['localhost', '127.0.0.1', '::1'].includes(dbUrl.hostname) ||
      decodeURIComponent(dbUrl.pathname) !== '/ctis_management_dev') {
    throw new Error('Expected local ctis_management_dev source connection');
  }
  dbUrl.pathname = '/ctis_management_demo';
  process.env.DATABASE_URL = dbUrl.toString();
  const { prisma } = await import('@/lib/prisma');
  try {
    const db = await prisma.$queryRaw<Array<{ name: string }>>`SELECT current_database() AS name`;
    if (db[0]?.name !== 'ctis_management_demo') throw new Error('Unexpected database');
    const client = await prisma.integrationClient.findUnique({ where: { clientId: ID } });
    if (!client) throw new Error('Group client not provisioned');
    const path = join(homedir(), '.config/ctis-hermes-group-v01/credentials.json');
    const credential = JSON.parse(await readFile(path, 'utf8')) as Record<string, unknown>;
    const hash = createHash('sha256').update(String(credential.client_secret ?? '')).digest('hex');
    if (credential.client_id !== ID || credential.assertion_issuer !== ISSUER ||
        client.assertionIssuer !== ISSUER || client.secretHash !== hash ||
        client.scopes.length !== 1 || client.scopes[0] !== SCOPE) {
      throw new Error('Group identity, secret hash or exact scope mismatch');
    }
    console.log('PASS: Client ID / issuer / secret hash / exact scope');
    console.log('Currently active:', client.isActive);
    if (mode === '--check') return;
    const next = mode === '--activate';
    const result = await prisma.integrationClient.updateMany({
      where: { id: client.id, clientId: ID, secretHash: hash, assertionIssuer: ISSUER, isActive: !next },
      data: { isActive: next },
    });
    if (result.count !== 1 && client.isActive !== next) throw new Error('Concurrent change: activation denied');
    console.log(next ? 'GROUP CLIENT ACTIVE; CRUD FLAGS REMAIN UNCHANGED' : 'GROUP CLIENT INACTIVE');
  } finally { await prisma.$disconnect(); }
}
main().catch((e: unknown) => { console.error('FAILED:', e instanceof Error ? e.message : 'unknown'); process.exitCode = 1; });
