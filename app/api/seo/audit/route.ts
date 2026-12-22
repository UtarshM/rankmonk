import { assertOwnDomain } from '@/lib/accountRules';
import { NextResponse } from 'next/server';
import { crawlDomainPages, CrawlError, MAX_CRAWL_PAGES } from '@/lib/realCrawler';
import { requirePaidUser, readJson, badRequest, errorResponse, rateLimit, normalizeDomain } from '@/lib/guards';

export async function POST(req: Request) {
  try {
    const g = await requirePaidUser();
    if (g.response) return g.response;
    const limited = rateLimit(`seo-audit:${g.user.email}`, 10, 60 * 60 * 1000);
    if (limited) return limited;

    const body = await readJson(req);
    if (!body) return badRequest('Invalid JSON body');

    const domain = normalizeDomain(body.domain);

    const notOwn = assertOwnDomain(g.user, domain);

    if (notOwn) return notOwn;
    if (!domain) return badRequest('Please enter a valid domain, for example example.com');

    const brandName = typeof body.brandName === 'string' ? body.brandName.slice(0, 100) : undefined;
    const requested = parseInt(String(body.crawlLimit ?? 50), 10) || 50;
    const crawlLimit = Math.max(1, Math.min(MAX_CRAWL_PAGES, requested));

    const auditResult = await crawlDomainPages(domain, crawlLimit, brandName);

    return NextResponse.json({ success: true, data: auditResult });
  } catch (err) {
    if (err instanceof CrawlError) {
      return NextResponse.json({ success: false, error: err.message }, { status: err.status });
    }
    return errorResponse(err, 'The audit failed. Please try again.');
  }
}
