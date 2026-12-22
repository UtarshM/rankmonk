import { createHmac, timingSafeEqual } from 'crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { findAccount, sessionSecret, type Account } from '@/lib/accounts';

const COOKIE = 'rankmonk_session';
const MAX_AGE = 30 * 24 * 60 * 60; // 30 days, in seconds

// The password hash is part of the signature, so changing a password ends its old sessions
const sign = (payload: string, account: Account) =>
  createHmac('sha256', sessionSecret()).update(`${payload}.${account.password_hash}`).digest();

export async function startSession(account: Account) {
  const payload = Buffer.from(
    JSON.stringify({ email: account.email, expires: Date.now() + MAX_AGE * 1000 })
  ).toString('base64url');
  (await cookies()).set(COOKIE, `${payload}.${sign(payload, account).toString('base64url')}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: MAX_AGE
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}

/** The signed-in account, read fresh from storage, or null. */
export async function getSessionUser(): Promise<Account | null> {
  const [payload, signature] = ((await cookies()).get(COOKIE)?.value || '').split('.');
  if (!payload || !signature) return null;

  let claims: { email?: unknown; expires?: unknown };
  try {
    claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (typeof claims?.email !== 'string' || typeof claims.expires !== 'number' || claims.expires < Date.now()) return null;

  const account = await findAccount(claims.email);
  if (!account) return null;
  const expected = sign(payload, account);
  const given = Buffer.from(signature, 'base64url');
  return given.length === expected.length && timingSafeEqual(given, expected) ? account : null;
}

export const unauthorized = () =>
  NextResponse.json({ success: false, error: 'Please sign in to continue.' }, { status: 401 });
