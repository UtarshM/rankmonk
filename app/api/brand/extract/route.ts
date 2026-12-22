import { assertOwnDomain } from '@/lib/accountRules';
import { NextResponse } from 'next/server';
import { extractBrandFromDomain, BrandExtractError } from '@/lib/brandExtractor';
import { requirePaidUser, readJson, badRequest, errorResponse, rateLimit, normalizeDomain } from '@/lib/guards';

export async function POST(req: Request) {
  try {
    const g = await requirePaidUser();
    if (g.response) return g.response;
    const limited = rateLimit(`brand-extract:${g.user.email}`, 20, 60 * 60 * 1000);
    if (limited) return limited;

    const body = await readJson(req);
    if (!body) return badRequest('Invalid JSON body');

    const domain = normalizeDomain(body.domain);

    const notOwn = assertOwnDomain(g.user, domain);

    if (notOwn) return notOwn;
    if (!domain) return badRequest('Please enter a valid domain, for example example.com');
    const targetMarket = typeof body.targetMarket === 'string' && body.targetMarket.trim()
      ? body.targetMarket.trim().slice(0, 60)
      : 'Pan India';
    const skipCrawl = Boolean(body.skipCrawl);

    const brand = await extractBrandFromDomain(domain, targetMarket, skipCrawl);
    return NextResponse.json({ success: true, data: brand });
  } catch (err) {
    if (err instanceof BrandExtractError) {
      return NextResponse.json({ success: false, error: err.message }, { status: err.status });
    }
    return errorResponse(err, 'Brand extraction failed. Please try again.');
  }
}
