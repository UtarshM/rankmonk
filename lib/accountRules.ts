import { NextResponse } from 'next/server';
import type { Account } from '@/lib/accounts';
import { normalizeDomain } from '@/lib/guards';

/**
 * Plan rules enforced on the server: one website per paid account, and per-plan usage allowances.
 * Admins and owners are exempt so the team can work on any client site.
 */

export const isStaff = (user: Pick<Account, 'role'>) => user.role === 'admin' || user.role === 'owner';

/** True when `domain` is the account's website or one of its subdomains. */
export function isOwnDomain(user: Pick<Account, 'domain' | 'role'>, raw: unknown): boolean {
  if (isStaff(user) || !user.domain) return true;
  const domain = normalizeDomain(raw);
  if (!domain) return true; // the route's own validation rejects bad input
  return domain === user.domain || domain.endsWith(`.${user.domain}`);
}

/** 403 response when a paid tool is pointed at a site other than the account's own; else null. */
export function assertOwnDomain(user: Pick<Account, 'domain' | 'role'>, raw: unknown): NextResponse | null {
  if (isOwnDomain(user, raw)) return null;
  return NextResponse.json(
    {
      success: false,
      error: `Your plan covers ${user.domain}. To work on another website, add a plan for it or contact support.`
    },
    { status: 403 }
  );
}

/** A paid member's website is fixed once set; staff and unpaid accounts can still change it. */
export function canChangeDomain(user: Pick<Account, 'domain' | 'role' | 'paid'>, next: string): boolean {
  if (isStaff(user) || !user.paid || !user.domain) return true;
  return next === user.domain;
}
