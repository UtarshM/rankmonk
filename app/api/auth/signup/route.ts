import { randomUUID } from 'crypto';
import { NextResponse } from 'next/server';
import { accountsAvailable, createAccount, normalizeEmail, publicUser, type Account } from '@/lib/accounts';
import { MIN_PASSWORD_LENGTH, hashPassword } from '@/lib/password';
import { startSession } from '@/lib/session';
import { clientIp, rateLimit } from '@/lib/guards';

const fail = (error: string, status: number) => NextResponse.json({ success: false, error }, { status });
const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

export async function POST(req: Request) {
  const limited = rateLimit(`signup:${clientIp(req)}`, 10, 60 * 60_000);
  if (limited) return limited;
  const body = await req.json().catch(() => null);
  const email = normalizeEmail(body?.email);
  const password = body?.password;

  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail('Enter a valid email address.', 400);
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH || password.length > 200) {
    return fail(`Use a password of at least ${MIN_PASSWORD_LENGTH} characters.`, 400);
  }
  if (!accountsAvailable()) return fail('Sign-up is not set up on this site yet.', 503);

  try {
    // Role, plan and payment are never taken from the request
    const account: Account = {
      id: `usr_${randomUUID()}`,
      email,
      name: text(body.name, 120) || email.split('@')[0],
      phone: text(body.phone, 30),
      password_hash: await hashPassword(password),
      role: 'member',
      plan: 'grow',
      paid: false,
      domain: '',
      failed_logins: 0,
      locked_until: null,
      created_at: new Date().toISOString()
    };
    if (!(await createAccount(account))) return fail('An account with this email already exists. Please sign in.', 409);

    await startSession(account);
    return NextResponse.json({ success: true, user: publicUser(account) });
  } catch (err) {
    console.error('[Signup]', (err as Error).message);
    return fail('Your account could not be created. Please try again.', 500);
  }
}
