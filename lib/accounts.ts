import { randomBytes } from 'crypto';
import fs from 'fs';
import path from 'path';
import { getSupabaseAdmin } from '@/lib/supabase';
import type { PlanTier } from '@/types';

export interface Account {
  id: string;
  email: string;
  name: string;
  phone: string;
  password_hash: string;
  role: 'member' | 'admin' | 'owner';
  plan: PlanTier;
  paid: boolean;
  domain: string;
  payment_id?: string | null;
  coupon_used?: string | null;
  failed_logins: number;
  locked_until: string | null;
  created_at: string;
}

const TABLE = 'app_accounts';
// Local development only: without Supabase keys, accounts go in this ignored file
const DEV_FILE = path.join(process.cwd(), 'data', 'accounts.json');

const useDatabase = () => Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);

export const accountsAvailable = () => useDatabase() || process.env.NODE_ENV !== 'production';

export const normalizeEmail = (email: unknown) => (typeof email === 'string' ? email.trim().toLowerCase() : '');

function readDevFile(): { secret: string; accounts: Account[] } {
  if (!accountsAvailable()) throw new Error('SUPABASE_SERVICE_ROLE_KEY is not set');
  if (fs.existsSync(DEV_FILE)) return JSON.parse(fs.readFileSync(DEV_FILE, 'utf8'));
  const fresh = { secret: randomBytes(32).toString('hex'), accounts: [] };
  writeDevFile(fresh);
  return fresh;
}

function writeDevFile(data: { secret: string; accounts: Account[] }) {
  fs.mkdirSync(path.dirname(DEV_FILE), { recursive: true });
  fs.writeFileSync(DEV_FILE, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
}

/** Key that signs sessions. Changing the Supabase service key signs everyone out. */
export const sessionSecret = () =>
  useDatabase() ? `rank-monk-session:${process.env.SUPABASE_SERVICE_ROLE_KEY}` : readDevFile().secret;

export async function findAccount(email: string): Promise<Account | null> {
  if (!useDatabase()) return readDevFile().accounts.find((a) => a.email === email) || null;
  const { data, error } = await getSupabaseAdmin().from(TABLE).select('*').eq('email', email).limit(1);
  if (error) throw new Error(error.message);
  return data[0] || null;
}

/** Returns false when the email is already registered. */
export async function createAccount(account: Account): Promise<boolean> {
  if (!useDatabase()) {
    const file = readDevFile();
    if (file.accounts.some((a) => a.email === account.email)) return false;
    file.accounts.push(account);
    writeDevFile(file);
    return true;
  }
  const { error } = await getSupabaseAdmin().from(TABLE).insert(account);
  if (error?.code === '23505') return false; // unique violation
  if (error) throw new Error(error.message);
  return true;
}

/** With ifFailedLogins, only updates when that count is still current; returns whether it did. */
export async function updateAccount(email: string, changes: Partial<Account>, ifFailedLogins?: number): Promise<boolean> {
  if (!useDatabase()) {
    const file = readDevFile();
    const account = file.accounts.find((a) => a.email === email);
    if (!account || (ifFailedLogins !== undefined && account.failed_logins !== ifFailedLogins)) return false;
    Object.assign(account, changes);
    writeDevFile(file);
    return true;
  }
  let query = getSupabaseAdmin().from(TABLE).update(changes).eq('email', email);
  if (ifFailedLogins !== undefined) query = query.eq('failed_logins', ifFailedLogins);
  const { data, error } = await query.select('id');
  if (error) throw new Error(error.message);
  return data.length > 0;
}

/** The fields a browser may see */
export const publicUser = (a: Account) => ({
  id: a.id,
  email: a.email,
  name: a.name,
  phone: a.phone,
  role: a.role,
  plan: a.plan,
  paid: a.paid,
  domain: a.domain,
  createdAt: a.created_at
});
