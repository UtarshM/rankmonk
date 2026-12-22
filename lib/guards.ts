import { NextResponse } from 'next/server';
import type { Account } from '@/lib/accounts';
import { getSessionUser } from '@/lib/session';
import { UnsafeUrlError } from '@/lib/safeFetch';

/** Helpers every API route uses for sign-in, paid-plan checks, body parsing and abuse limits. */

type Guarded = { user: Account; response?: undefined } | { user?: undefined; response: NextResponse };

export async function requireUser(): Promise<Guarded> {
  const user = await getSessionUser();
  if (!user) {
    return { response: NextResponse.json({ success: false, error: 'Please sign in to continue.' }, { status: 401 }) };
  }
  return { user };
}

/** Signed in and on a paid plan. Use for anything that costs money to run (AI, crawling, publishing). */
export async function requirePaidUser(): Promise<Guarded> {
  const result = await requireUser();
  if (result.response) return result;
  if (!result.user.paid) {
    return {
      response: NextResponse.json(
        { success: false, error: 'This feature needs an active plan. Choose a plan to continue.' },
        { status: 402 }
      )
    };
  }
  return result;
}

/** Parses a JSON object body; returns null for a missing, malformed or non-object body. */
export async function readJson<T = Record<string, any>>(req: Request): Promise<T | null> {
  try {
    const body = await req.json();
    return body && typeof body === 'object' && !Array.isArray(body) ? (body as T) : null;
  } catch {
    return null;
  }
}

export const badRequest = (error: string) => NextResponse.json({ success: false, error }, { status: 400 });

/** Maps an error to a safe JSON response: blocked URLs become 400, everything else a generic 500. */
export function errorResponse(err: unknown, fallback = 'Something went wrong. Please try again.', opts: { expose?: boolean } = {}) {
  if (err instanceof UnsafeUrlError) return badRequest(err.message);
  console.error(err);
  // expose: the message comes from an outside service the user configured (e.g. "Bad credentials" from GitHub)
  if (opts.expose && err instanceof Error && err.message) {
    return NextResponse.json({ success: false, error: err.message.slice(0, 300) }, { status: 502 });
  }
  return NextResponse.json({ success: false, error: fallback }, { status: 500 });
}

// Best-effort in-memory limiter. On serverless each instance has its own counters, so this
// slows abuse down rather than enforcing an exact quota.
const buckets = new Map<string, { count: number; reset: number }>();

export function clientIp(req: Request) {
  return (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || req.headers.get('x-real-ip') || 'unknown';
}

/** Returns a 429 response when `key` has made more than `limit` calls in `windowMs`, else null. */
export function rateLimit(key: string, limit: number, windowMs: number): NextResponse | null {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.reset < now) {
    buckets.set(key, { count: 1, reset: now + windowMs });
    if (buckets.size > 10000) {
      for (const [k, v] of buckets) if (v.reset < now) buckets.delete(k);
    }
    return null;
  }
  bucket.count++;
  if (bucket.count > limit) {
    return NextResponse.json(
      { success: false, error: 'Too many requests. Please wait a moment and try again.' },
      { status: 429, headers: { 'Retry-After': String(Math.ceil((bucket.reset - now) / 1000)) } }
    );
  }
  return null;
}

/** Strips scheme, path and port from user input and returns a bare lowercase hostname, or '' if invalid. */
export function normalizeDomain(input: unknown): string {
  if (typeof input !== 'string') return '';
  const host = input
    .trim()
    .toLowerCase()
    .replace(/^[a-z]+:\/\//, '')
    .replace(/^www\./, '')
    .split(/[/?#]/)[0]
    .replace(/:\d+$/, '');
  return /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host) ? host : '';
}
