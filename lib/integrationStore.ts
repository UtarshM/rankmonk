import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';
import fs from 'fs';
import path from 'path';
import { getSupabaseAdmin, hasSupabaseAdmin } from '@/lib/supabase';

/**
 * Per-account integration settings (GitHub / WordPress / Search Console credentials).
 * Production: Supabase table user_integrations, encrypted with AES-256-GCM using
 * INTEGRATIONS_ENCRYPTION_KEY. Local development without Supabase: data/user-integrations/.
 * `scope` is a domain, or GLOBAL_SCOPE for account-wide defaults.
 */

export const GLOBAL_SCOPE = '__global__';
const TABLE = 'user_integrations';

function encryptionKey(): Buffer | null {
  const raw = process.env.INTEGRATIONS_ENCRYPTION_KEY;
  // Any string works: it is hashed to 32 bytes. Use a long random value (openssl rand -hex 32).
  return raw ? createHash('sha256').update(raw).digest() : null;
}

function seal(data: unknown): unknown {
  const key = encryptionKey();
  if (!key) {
    if (process.env.NODE_ENV === 'production') throw new Error('INTEGRATIONS_ENCRYPTION_KEY is not set');
    return data;
  }
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(data), 'utf8'), cipher.final()]);
  return { v: 1, iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), body: body.toString('base64') };
}

function open(stored: any): any {
  if (!stored || stored.v !== 1 || !stored.body) return stored || {};
  const key = encryptionKey();
  if (!key) throw new Error('INTEGRATIONS_ENCRYPTION_KEY is not set');
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(stored.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(stored.tag, 'base64'));
  const text = Buffer.concat([decipher.update(Buffer.from(stored.body, 'base64')), decipher.final()]).toString('utf8');
  return JSON.parse(text);
}

function devFile(email: string, scope: string) {
  const dir = path.join(process.cwd(), 'data', 'user-integrations', encodeURIComponent(email.toLowerCase().trim()));
  const name = scope === GLOBAL_SCOPE ? 'global' : scope.replace(/[^a-z0-9.-]/g, '_');
  return path.join(dir, `${name}.json`);
}

function assertStorage() {
  if (!hasSupabaseAdmin() && process.env.NODE_ENV === 'production') throw new Error('SUPABASE_SERVICE_ROLE_KEY is not set');
}

export async function readIntegrationDoc(email: string, scope: string): Promise<any | null> {
  assertStorage();
  if (!hasSupabaseAdmin()) {
    const file = devFile(email, scope);
    if (!fs.existsSync(file)) return null;
    try {
      return open(JSON.parse(fs.readFileSync(file, 'utf8')));
    } catch {
      return null;
    }
  }
  const { data, error } = await getSupabaseAdmin().from(TABLE).select('data').eq('owner_email', email).eq('scope', scope).limit(1);
  if (error) throw new Error(error.message);
  return data?.[0] ? open((data[0] as any).data) : null;
}

export async function writeIntegrationDoc(email: string, scope: string, doc: unknown): Promise<void> {
  assertStorage();
  const sealed = seal(doc);
  if (!hasSupabaseAdmin()) {
    const file = devFile(email, scope);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(sealed, null, 2), { encoding: 'utf8', mode: 0o600 });
    return;
  }
  const { error } = await getSupabaseAdmin()
    .from(TABLE)
    .upsert({ owner_email: email, scope, data: sealed, updated_at: new Date().toISOString() }, { onConflict: 'owner_email,scope' });
  if (error) throw new Error(error.message);
}
