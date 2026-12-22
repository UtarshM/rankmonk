import { NextResponse } from 'next/server';
import { accountsAvailable, findAccount, normalizeEmail, publicUser, updateAccount } from '@/lib/accounts';
import { verifyPassword } from '@/lib/password';
import { startSession } from '@/lib/session';
import { clientIp, rateLimit } from '@/lib/guards';

const MAX_FAILED = 10;
const LOCK_MS = 15 * 60 * 1000;

const fail = (error: string, status: number) => NextResponse.json({ success: false, error }, { status });
const tooMany = () => fail('Too many sign-in attempts. Please wait 15 minutes and try again.', 429);

export async function POST(req: Request) {
  // Per-IP limit on top of the per-account lockout, so one source can't lock out many accounts
  const limited = rateLimit(`login:${clientIp(req)}`, 20, 15 * 60_000);
  if (limited) return limited;
  const body = await req.json().catch(() => null);
  const email = normalizeEmail(body?.email);
  const password = body?.password;
  if (!email || typeof password !== 'string' || !password || password.length > 200) {
    return fail('Enter your email and password.', 400);
  }
  if (!accountsAvailable()) return fail('Sign-in is not set up on this site yet.', 503);

  try {
    const account = await findAccount(email);
    if (account?.locked_until && new Date(account.locked_until).getTime() > Date.now()) return tooMany();

    if (account) {
      // Count the attempt before checking it, so guesses sent in parallel cannot dodge the limit.
      // The count only goes back to 0 after a correct password: resetting it when locking would
      // let a delayed request match the old count and lift the lock.
      const attempts = account.failed_logins + 1;
      const counted = await updateAccount(
        email,
        {
          failed_logins: attempts,
          ...(attempts % MAX_FAILED === 0 && { locked_until: new Date(Date.now() + LOCK_MS).toISOString() })
        },
        account.failed_logins
      );
      if (!counted) return fail('Another sign-in is in progress. Please try again.', 429);
    }

    if (!(await verifyPassword(password, account?.password_hash)) || !account) {
      return fail('Incorrect email or password.', 401);
    }

    await updateAccount(email, { failed_logins: 0, locked_until: null });
    await startSession(account);
    return NextResponse.json({ success: true, user: publicUser(account) });
  } catch (err) {
    console.error('[Login]', (err as Error).message);
    return fail('Sign-in is unavailable right now. Please try again.', 500);
  }
}
