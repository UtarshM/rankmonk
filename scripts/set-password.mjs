// Creates an account or resets its password.
//   node scripts/set-password.mjs you@example.com --owner
// --owner gives full access without a paid plan. Leave it out when resetting a customer's password.
import { randomUUID } from 'crypto';
import { createInterface } from 'readline';
import { createClient } from '@supabase/supabase-js';
import { MIN_PASSWORD_LENGTH, hashPassword } from '../lib/password.ts';

const email = (process.argv[2] || '').trim().toLowerCase();
const owner = process.argv.includes('--owner');
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error('Usage: node scripts/set-password.mjs you@example.com [--owner]');
  process.exit(1);
}

const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
const lines = rl[Symbol.asyncIterator]();
const write = rl._writeToOutput?.bind(rl);
async function askHidden(question) {
  process.stdout.write(question);
  rl._writeToOutput = () => {}; // do not show what is typed
  const { value = '' } = await lines.next();
  rl._writeToOutput = write;
  process.stdout.write('\n');
  return value.trim();
}

const url = process.env.SUPABASE_URL || 'https://leixbizqjzahwhaqnflw.supabase.co';
console.log(`Database: ${url}`);
const key = process.env.SUPABASE_SERVICE_ROLE_KEY || (await askHidden('Supabase service role key: '));
const password = await askHidden(`New password for ${email}: `);
const again = await askHidden('Type it again: ');
rl.close();

if (!key) throw new Error('The service role key is required.');
if (password !== again) throw new Error('The passwords do not match. Nothing was changed.');
if (password.length < MIN_PASSWORD_LENGTH) throw new Error(`Use at least ${MIN_PASSWORD_LENGTH} characters. Nothing was changed.`);

const table = createClient(url, key, { auth: { persistSession: false } }).from('app_accounts');
const changes = {
  password_hash: await hashPassword(password),
  failed_logins: 0,
  locked_until: null,
  ...(owner && { role: 'owner', plan: 'scale', paid: true })
};

const updated = await table.update(changes).eq('email', email).select('id');
if (updated.error) throw new Error(updated.error.message);
if (updated.data.length === 0) {
  const { error } = await table.insert({ id: `usr_${randomUUID()}`, email, name: email.split('@')[0], ...changes });
  if (error) throw new Error(error.message);
}
console.log(updated.data.length ? `Password changed for ${email}. Old sessions are signed out.` : `Account created for ${email}.`);
