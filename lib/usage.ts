import { NextResponse } from 'next/server';
import type { Account } from '@/lib/accounts';
import { isStaff } from '@/lib/accountRules';
import { readIntegrationDoc, writeIntegrationDoc } from '@/lib/integrationStore';
import { PLAN_CONFIG } from '@/types';

/**
 * Plan allowances (articles and images per 6-month plan), counted on the server per account.
 * Stored encrypted in user_integrations under a reserved scope; a new payment starts a new period.
 */

export type UsageKind = 'articles' | 'images';
const SCOPE = '__usage__';

interface UsageDoc {
  period: string;
  articles: number;
  images: number;
}

const periodOf = (user: Account) => user.payment_id || user.coupon_used || 'plan';

async function readUsage(user: Account): Promise<UsageDoc> {
  const doc = (await readIntegrationDoc(user.email, SCOPE)) as UsageDoc | null;
  const period = periodOf(user);
  if (!doc || doc.period !== period) return { period, articles: 0, images: 0 };
  return { period, articles: Number(doc.articles) || 0, images: Number(doc.images) || 0 };
}

export async function getUsage(user: Account) {
  const used = await readUsage(user);
  const plan = PLAN_CONFIG[user.plan] || PLAN_CONFIG.grow;
  return {
    unlimited: isStaff(user),
    articles: { used: used.articles, limit: plan.articles },
    images: { used: used.images, limit: plan.images }
  };
}

/**
 * Reserves one unit before an expensive generation. Returns a response to send back when the
 * allowance is used up, or a `release` function to call if the generation then fails.
 */
export async function reserveUsage(
  user: Account,
  kind: UsageKind
): Promise<{ response: NextResponse; release?: undefined } | { response?: undefined; release: () => Promise<void> }> {
  if (isStaff(user)) return { release: async () => {} };
  const limit = (PLAN_CONFIG[user.plan] || PLAN_CONFIG.grow)[kind];
  const used = await readUsage(user);
  if (used[kind] >= limit) {
    const what = kind === 'articles' ? 'articles' : 'AI images';
    return {
      response: NextResponse.json(
        {
          success: false,
          error: `You've used all ${limit} ${what} in your ${PLAN_CONFIG[user.plan]?.name || ''} plan. Upgrade your plan to create more.`,
          code: 'quota_exceeded',
          usage: { used: used[kind], limit }
        },
        { status: 402 }
      )
    };
  }
  used[kind] += 1;
  await writeIntegrationDoc(user.email, SCOPE, used);
  return {
    release: async () => {
      try {
        const now = await readUsage(user);
        now[kind] = Math.max(0, now[kind] - 1);
        await writeIntegrationDoc(user.email, SCOPE, now);
      } catch (e) {
        console.warn('[usage] release failed', (e as Error).message);
      }
    }
  };
}
