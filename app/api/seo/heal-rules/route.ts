import { assertOwnDomain } from '@/lib/accountRules';
import { NextRequest, NextResponse } from 'next/server';
import { badRequest, clientIp, errorResponse, normalizeDomain, rateLimit, readJson, requirePaidUser, requireUser } from '@/lib/guards';
import { embedSnippet, getOwnRules, rulesForEmbed, saveOwnRules, sanitizePageRule, routeKey } from '@/lib/healRules';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
};

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

/**
 * Public (heal.js): GET ?domain=x&key=K returns that site's rules, or rules: null.
 * Dashboard:        GET ?mine=1&domain=x returns the signed-in account's rules, site key and embed tag.
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const domain = normalizeDomain(searchParams.get('domain'));
    if (!domain) return badRequest('A valid domain is required');

    if (searchParams.get('mine')) {
      const guard = await requireUser();
      if (guard.response) return guard.response;
      const { rules, siteKey } = await getOwnRules(domain, guard.user.email);
      return NextResponse.json(
        { success: true, rules, siteKey, embedSnippet: embedSnippet(domain, siteKey) },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const limited = rateLimit(`heal:${clientIp(req)}`, 120, 60_000);
    if (limited) return limited;

    const key = (searchParams.get('key') || '').slice(0, 64);
    const rules = await rulesForEmbed(domain, key);
    return NextResponse.json(
      { success: true, rules },
      { headers: { ...CORS, 'Cache-Control': 'public, max-age=60, s-maxage=60' } }
    );
  } catch (err) {
    return errorResponse(err, 'Failed to retrieve rules');
  }
}

export async function POST(req: NextRequest) {
  try {
    const guard = await requirePaidUser();
    if (guard.response) return guard.response;
    const limited = rateLimit(`heal-post:${guard.user.email}`, 30, 60_000);
    if (limited) return limited;

    const body = await readJson(req);
    if (!body) return badRequest('Invalid request');
    const domain = normalizeDomain(body.domain);
    const notOwn = assertOwnDomain(guard.user, domain);
    if (notOwn) return notOwn;
    if (!domain) return badRequest('A valid domain is required');

    const { rules } = await getOwnRules(domain, guard.user.email);

    if (body.pages && typeof body.pages === 'object') {
      for (const [route, rule] of Object.entries(body.pages)) {
        const key = routeKey(route, domain);
        if (key) rules.pages[key] = { ...rules.pages[key], ...sanitizePageRule(rule, domain) };
      }
    }

    if (Array.isArray(body.newFixes)) {
      for (const fix of body.newFixes.slice(0, 200)) {
        const key = routeKey(fix?.url || '/', domain);
        if (!key) continue;
        const patch: Record<string, unknown> = {};
        if (fix.type === 'meta_description') patch.metaDesc = fix.value;
        else if (fix.type === 'title') patch.title = fix.value;
        else if (fix.type === 'alt_text') patch.defaultAlt = fix.value;
        else if (fix.type === 'schema') {
          try {
            patch.schema = typeof fix.value === 'string' ? JSON.parse(fix.value) : fix.value;
          } catch {
            continue;
          }
        }
        rules.pages[key] = { ...rules.pages[key], ...sanitizePageRule(patch, domain) };
      }
    }

    if (typeof body.brandName === 'string') rules.brandName = body.brandName;
    const saved = await saveOwnRules(domain, guard.user.email, rules);

    return NextResponse.json({
      success: true,
      rules: saved.rules,
      siteKey: saved.siteKey,
      embedSnippet: embedSnippet(domain, saved.siteKey),
      activeRulesCount: Object.keys(saved.rules.pages).length
    });
  } catch (err) {
    return errorResponse(err, 'Failed to save rules');
  }
}
