import { auditPageForGeo, GeoTestResult, decodeHtmlEntities } from './brandExtractor';
import { safeFetch, UnsafeUrlError } from './safeFetch';

/** Thrown when a crawl cannot produce real data. status: 400 = invalid domain, 502 = site unreachable. */
export class CrawlError extends Error {
  status: 400 | 502;
  constructor(message: string, status: 400 | 502) {
    super(message);
    this.name = 'CrawlError';
    this.status = status;
  }
}

export const MAX_CRAWL_PAGES = 100;

export interface RealCrawledPage {
  id: string;
  url: string;
  status: number;
  loadTimeMs: number;
  title: string;
  titleChars: number;
  metaDesc: string;
  metaChars: number;
  canonical: string;
  isCanonicalised: boolean;
  robotsTag: string;
  isNoIndex: boolean;
  h1: string | null;
  h1Count: number;
  wordCount: number;
  schemaTypes: string[];
  missingAltCount: number;
  missingAltImages: string[];
  issuesCount: number;
  geoScore: number;
  geoTests: GeoTestResult[];
  finalUrl?: string;
  hasViewport?: boolean;
}

export interface RealSeoIssue {
  id: string;
  title: string;
  desc: string;
  impact: 'Critical' | 'Important' | 'Minor' | 'Passed';
  impactBadge: string;
  howToFix: string;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  impactLevel: 'HIGH' | 'MEDIUM' | 'LOW';
  whatIsThis: string;
  howDoIFix: string;
  failedPages: { id: string; url: string; detail?: string }[];
  groups?: {
    sharedContent: string;
    count: number;
    pages: { id: string; url: string; detail?: string }[];
  }[];
}

export interface RealCrawlAuditResult {
  domain: string;
  brandName: string;
  crawlLimit: number;
  totalPagesAudited: number;
  crawlHealth: number;
  seoScore: number;
  crawledAt: string;
  pages: RealCrawledPage[];
  issues: RealSeoIssue[];
  summary: {
    criticalCount: number;
    importantCount: number;
    minorCount: number;
    passedCount: number;
  };
}

function cleanDomain(raw: string): string {
  if (!raw) return '';
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .split('/')[0]
    .split('?')[0]
    .replace(/[^a-z0-9.-]/g, '');
}

function normalizeUrl(rawUrl: string, domain: string): string | null {
  try {
    let clean = rawUrl.trim();
    if (clean.startsWith('//')) clean = `https:${clean}`;
    else if (clean.startsWith('/')) clean = `https://${domain}${clean}`;
    else if (!clean.startsWith('http://') && !clean.startsWith('https://')) {
      clean = `https://${domain}/${clean}`;
    }

    const parsed = new URL(clean);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const targetDomain = domain.toLowerCase().replace(/^www\./, '');

    // Must match domain or direct content subdomain
    if (host !== targetDomain) {
      // Exclude standalone app/portal/auth subdomains unless target domain specifically targets them
      const isAppSubdomain = /^(?:booking|app|portal|api|auth|admin|dashboard|login|mail|cdn|assets|status|checkout)\./i.test(host);
      if (isAppSubdomain && !targetDomain.startsWith(host.split('.')[0])) {
        return null;
      }
      if (!host.endsWith(`.${targetDomain}`)) {
        return null;
      }
    }

    // Filter out non-html extensions
    if (parsed.pathname.match(/\.(png|jpg|jpeg|gif|svg|webp|ico|pdf|zip|tar|gz|css|js|xml|txt|json|woff|woff2|ttf|eot)$/i)) {
      return null;
    }

    // Remove hash and trailing slash (except root)
    parsed.hash = '';
    let result = parsed.origin + parsed.pathname;
    if (result.endsWith('/') && result !== `${parsed.origin}/`) {
      result = result.slice(0, -1);
    }
    return result;
  } catch {
    return null;
  }
}

// Concurrency pool helper to run async tasks in parallel with a concurrency limit
async function runWithConcurrency<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  const executing: Promise<void>[] = [];

  for (const item of items) {
    const p = Promise.resolve().then(() => fn(item)).then(res => {
      results.push(res);
    });
    executing.push(p);

    if (executing.length >= limit) {
      await Promise.race(executing);
      // Remove settled promises
      for (let i = executing.length - 1; i >= 0; i--) {
        // @ts-ignore
        if (executing[i].status === 'fulfilled' || executing[i].status === 'rejected') {
          executing.splice(i, 1);
        }
      }
    }
  }

  await Promise.all(executing);
  return results;
}

/**
 * 100% Real Website Crawler & Sitefire-Compliant Technical SEO Auditor
 */
export async function crawlDomainPages(
  rawDomain: string,
  limit: number = 20,
  brandName?: string
): Promise<RealCrawlAuditResult> {
  const domain = cleanDomain(rawDomain);
  if (!/^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)) {
    throw new CrawlError('Please enter a valid domain, for example example.com', 400);
  }
  const brand = brandName || domain.split('.')[0].toUpperCase();
  const rootUrl = `https://${domain}`;

  const targetLimit = Math.max(1, Math.min(MAX_CRAWL_PAGES, Math.floor(Number(limit)) || 20));
  let lastFetchError = '';
  const queue: string[] = [rootUrl];
  const visited = new Set<string>();
  const crawledPages: RealCrawledPage[] = [];
  const unreachableUrls: string[] = [];

  // Step 1: Discover URLs via sitemap.xml
  try {
    const sitemapRes = await safeFetch(`${rootUrl}/sitemap.xml`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RankMonkBot/2.0; +https://rankmonk.in)' },
      signal: AbortSignal.timeout(4000)
    });
    if (sitemapRes.ok) {
      const xml = await sitemapRes.text();
      const locMatches = Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/gi)).map(m => m[1].trim());
      for (const rawLoc of locMatches) {
        const norm = normalizeUrl(rawLoc, domain);
        if (norm && !queue.includes(norm)) {
          queue.push(norm);
          if (queue.length >= targetLimit * 2) break;
        }
      }
    }
  } catch (e) {}

  // Step 2: Concurrently crawl discovered pages up to target limit
  while (queue.length > 0 && crawledPages.length < targetLimit) {
    const batchSize = Math.min(6, targetLimit - crawledPages.length);
    const batchUrls: string[] = [];

    while (queue.length > 0 && batchUrls.length < batchSize) {
      const nextUrl = queue.shift()!;
      const norm = normalizeUrl(nextUrl, domain);
      if (norm && !visited.has(norm)) {
        visited.add(norm);
        batchUrls.push(norm);
      }
    }

    if (batchUrls.length === 0) break;

    const batchResults = await Promise.all(
      batchUrls.map(async (pageUrl) => {
        const startTime = Date.now();
        let status = 0;
        let html = '';
        let finalUrl = pageUrl;

        try {
          const res = await safeFetch(pageUrl, {
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 RankMonkBot/2.0',
              'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
            },
            signal: AbortSignal.timeout(5000)
          });
          status = res.status;
          finalUrl = res.url || pageUrl;
          const contentType = (res.headers.get('content-type') || '').toLowerCase();
          // Non-HTML responses (JSON, images, PDFs...) are not pages
          if (contentType && !contentType.includes('text/html') && !contentType.includes('application/xhtml')) {
            lastFetchError = `Responded with non-HTML content (${contentType.split(';')[0]})`;
            return null;
          }
          html = (await res.text()).slice(0, 2_000_000);
        } catch (err) {
          lastFetchError = err instanceof UnsafeUrlError ? err.message : (err as Error)?.message || 'Connection failed';
          status = 504; // Gateway / Timeout
        }
        if (status === 504 && !html) {
          return { unreachable: true as const, url: pageUrl };
        }

        const loadTimeMs = Date.now() - startTime;

        // Title
        const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
        const title = titleMatch ? decodeHtmlEntities(titleMatch[1].replace(/\s+/g, ' ').trim()) : '';

        // Meta Description (search name="description" with high priority, then og:description)
        let metaDesc = '';
        const metaTags = html.match(/<meta\b[^>]*>/gi) || [];
        for (const tag of metaTags) {
          const isDesc = /name\s*=\s*["']description["']/i.test(tag);
          if (isDesc) {
            const contentMatch = tag.match(/content\s*=\s*"([^"]*)"/i) || tag.match(/content\s*=\s*'([^']*)'/i);
            if (contentMatch) {
              metaDesc = decodeHtmlEntities(contentMatch[1].replace(/\s+/g, ' ').trim());
              break;
            }
          }
        }
        if (!metaDesc) {
          for (const tag of metaTags) {
            const isOgDesc = /property\s*=\s*["']og:description["']/i.test(tag);
            if (isOgDesc) {
              const contentMatch = tag.match(/content\s*=\s*"([^"]*)"/i) || tag.match(/content\s*=\s*'([^']*)'/i);
              if (contentMatch) {
                metaDesc = decodeHtmlEntities(contentMatch[1].replace(/\s+/g, ' ').trim());
                break;
              }
            }
          }
        }

        // Canonical
        const canonicalMatch = html.match(/<link\s+[^>]*rel=["']canonical["'][^>]*href=["']([^"']*)["']/i) ||
                               html.match(/<link\s+[^>]*href=["']([^"']*)["'][^>]*rel=["']canonical["']/i);
        let canonical = canonicalMatch ? canonicalMatch[1].trim() : '';
        if (canonical) {
          const normCanonical = normalizeUrl(canonical, domain);
          if (normCanonical) canonical = normCanonical;
        }
        const hasCanonical = Boolean(canonical);
        const isCanonicalised = Boolean(canonical && canonical !== pageUrl && canonical !== `${pageUrl}/`);

        // Robots meta tag (checking for noindex / nofollow)
        const robotsMatch = html.match(/<meta\s+[^>]*name=["']robots["'][^>]*content=["']([^"']*)["']/i) ||
                            html.match(/<meta\s+[^>]*content=["']([^"']*)["'][^>]*name=["']robots["']/i);
        const robotsTag = robotsMatch ? robotsMatch[1].trim().toLowerCase() : '';
        const isNoIndex = robotsTag.includes('noindex');

        // Heading tags (Support raw <h1>, aria-level="1" role="heading", or Next.js / SPA hydration headers)
        let h1Matches = Array.from(html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)).map(m =>
          decodeHtmlEntities(m[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim())
        ).filter(Boolean);

        // Fallback for SPAs / accessible headings with role="heading" aria-level="1"
        if (h1Matches.length === 0) {
          const ariaH1Matches = Array.from(html.matchAll(/<[^>]+role=["']heading["'][^>]+aria-level=["']1["'][^>]*>([\s\S]*?)<\/[^>]+>/gi)).map(m =>
            decodeHtmlEntities(m[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim())
          ).filter(Boolean);
          if (ariaH1Matches.length > 0) {
            h1Matches = ariaH1Matches;
          }
        }

        // SPA detection: if page has client-side redirect or Next.js / React page title heading
        if (h1Matches.length === 0 && (html.includes('id="__NEXT_DATA__"') || html.includes('window.__INITIAL_STATE__') || html.includes('react-root') || html.includes('_next'))) {
          const spaHeading = html.match(/"heading":\s*"([^"]+)"/i) || html.match(/"title":\s*"([^"]+)"/i);
          if (spaHeading && spaHeading[1] && spaHeading[1].length > 3 && spaHeading[1].length < 100) {
            h1Matches = [decodeHtmlEntities(spaHeading[1].trim())];
          }
        }

        const h1 = h1Matches[0] || null;
        const h1Count = h1Matches.length;

        // Word count
        const cleanBody = html
          .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
          .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
          .replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, '')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        const wordCount = cleanBody ? cleanBody.split(/\s+/).length : 0;

        // Missing Alt tags on content <img> (Exclude tracking pixels, SVGs, base64 1x1, decorative icons)
        const imgMatches = html.match(/<img\b[^>]*>/gi) || [];
        const missingAltImages: string[] = [];
        for (const img of imgMatches) {
          // Skip tracking pixels, tiny spacers, or hidden beacons
          if (img.includes('width="1"') || img.includes("width='1'") || img.includes('aria-hidden="true"')) continue;
          const altAttr = img.match(/\balt=["']([^"']*)["']/i);
          if (!altAttr || !altAttr[1].trim()) {
            const srcAttr = img.match(/\bsrc=["']([^"']+)["']/i);
            const src = srcAttr ? srcAttr[1] : '';
            // Filter out 1x1 data gifs, analytics beacons, spacer images
            if (src && !src.startsWith('data:image/gif') && !src.includes('pixel') && !src.includes('beacon') && !src.includes('spacer')) {
              missingAltImages.push(src);
            }
          }
        }

        // Schema.org Structured Data Types
        const schemaTypes: string[] = [];
        const ldMatches = Array.from(html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi));
        for (const lm of ldMatches) {
          try {
            const parsed = JSON.parse(lm[1].trim());
            const items = Array.isArray(parsed) ? parsed : (parsed['@graph'] ? parsed['@graph'] : [parsed]);
            for (const it of items) {
              if (it && it['@type']) {
                const types = Array.isArray(it['@type']) ? it['@type'] : [it['@type']];
                types.forEach((t: string) => {
                  if (!schemaTypes.includes(t)) schemaTypes.push(t);
                });
              }
            }
          } catch {}
        }

        // Extract internal links to expand crawl queue
        if (crawledPages.length + queue.length < targetLimit * 2) {
          const hrefs = Array.from(html.matchAll(/<a\b[^>]+href=["']([^"']+)["']/gi)).map(m => m[1].trim());
          for (const h of hrefs) {
            const nextNorm = normalizeUrl(h, domain);
            if (nextNorm && !visited.has(nextNorm) && !queue.includes(nextNorm)) {
              queue.push(nextNorm);
            }
          }
        }

        // Run Sitefire 11 GEO Tests for this page
        const geoAudit = auditPageForGeo(pageUrl, title, metaDesc, h1 || '', wordCount, schemaTypes);

        // Issues count for this page
        let pageIssues = 0;
        if (status !== 200) pageIssues++;
        if (!title || title.length > 65 || title.length < 30) pageIssues++;
        const hasViewport = /<meta\b[^>]*name\s*=\s*["']?viewport\b[^>]*>/i.test(html);
        if (!hasViewport) pageIssues++;
        if (!metaDesc || metaDesc.length > 160 || metaDesc.length < 70) pageIssues++;
        if (h1Count !== 1) pageIssues++;
        if (isCanonicalised) pageIssues++;
        if (isNoIndex) pageIssues++;
        if (missingAltImages.length > 0) pageIssues++;

        return {
          id: `p_${crawledPages.length + Math.random().toString(36).slice(2, 7)}`,
          url: pageUrl,
          status,
          loadTimeMs,
          title,
          titleChars: title.length,
          metaDesc: metaDesc || '',
          metaChars: metaDesc.length,
          canonical,
          isCanonicalised,
          robotsTag,
          isNoIndex,
          h1,
          h1Count,
          wordCount,
          schemaTypes,
          missingAltCount: missingAltImages.length,
          missingAltImages: missingAltImages.slice(0, 5),
          issuesCount: pageIssues,
          geoScore: geoAudit.geoScore,
          geoTests: geoAudit.geoTests,
          finalUrl,
          hasViewport
        } as RealCrawledPage;
      })
    );

    for (const r of batchResults) {
      if (!r) continue;
      if ('unreachable' in r) {
        unreachableUrls.push(r.url);
        continue;
      }
      crawledPages.push(r);
    }
  }

  // No fabricated pages: if nothing real came back, report it.
  if (crawledPages.length === 0) {
    throw new CrawlError(
      `Could not crawl ${domain}: ${lastFetchError || 'the site did not return any HTML pages'}.`,
      502
    );
  }

  // Pages that timed out or refused the connection count as broken
  for (const url of unreachableUrls) {
    crawledPages.push({
      id: `p_${crawledPages.length}_${Math.random().toString(36).slice(2, 7)}`,
      url,
      status: 0,
      loadTimeMs: 0,
      title: '',
      titleChars: 0,
      metaDesc: '',
      metaChars: 0,
      canonical: '',
      isCanonicalised: false,
      robotsTag: '',
      isNoIndex: false,
      h1: null,
      h1Count: 0,
      wordCount: 0,
      schemaTypes: [],
      missingAltCount: 0,
      missingAltImages: [],
      issuesCount: 1,
      geoScore: 0,
      geoTests: []
    });
  }
  const livePages = crawledPages.filter(p => p.status > 0);

  // Step 3: Analyze Real Issues from Crawled Pages (Matching Sitefire & RankMonk UI)
  const issues: RealSeoIssue[] = [];

  // Issue 1: Broken Pages (HTTP 4xx / 5xx)
  const brokenPages = crawledPages.filter(p => p.status >= 400 || p.status === 0);
  if (brokenPages.length > 0) {
    issues.push({
      id: 'broken-pages',
      title: `${brokenPages.length} page${brokenPages.length > 1 ? 's are' : ' is'} returning HTTP error status codes`,
      desc: 'Broken pages return 404 or server error responses, disrupting user navigation and depleting search crawl budget.',
      impact: 'Critical',
      impactBadge: 'bg-red-50 text-red-700 border-red-200',
      howToFix: 'Repair broken URLs or set up permanent 301 redirects to active, relevant pages.',
      difficulty: 'EASY',
      impactLevel: 'HIGH',
      whatIsThis: 'Search engine crawlers allocate a finite crawl budget to each domain. When a crawler hits broken links or server errors, it ceases crawling deeper pages and penalizes overall domain crawl health.',
      howDoIFix: `Inspect the failed URLs below. If the page was permanently moved, return a 301 redirect. If removed intentionally, ensure no internal links still point to it.`,
      failedPages: brokenPages.map(p => ({ id: p.id, url: p.url, detail: p.status === 0 ? 'No response (timeout or connection refused)' : `HTTP Status: ${p.status}` }))
    });
  }

  // Issue 2: 'noindex' directive blocking search engines
  const noIndexPages = crawledPages.filter(p => p.isNoIndex);
  if (noIndexPages.length > 0) {
    issues.push({
      id: 'noindex-blocking',
      title: `${noIndexPages.length} page${noIndexPages.length > 1 ? 's have' : ' has'} a 'noindex' directive blocking search engines`,
      desc: 'The robots meta tag explicitly instructs Google, Bing, and AI crawlers not to index these pages.',
      impact: 'Critical',
      impactBadge: 'bg-red-50 text-red-700 border-red-200',
      howToFix: 'Remove the "noindex" attribute from <meta name="robots"> if these pages should rank publicly.',
      difficulty: 'EASY',
      impactLevel: 'HIGH',
      whatIsThis: 'A <meta name="robots" content="noindex"> tag guarantees that search engines will purge the URL from their index. Only keep this on private portals, thank-you pages, or staging routes.',
      howDoIFix: `Edit the head template of the affected pages to change content="noindex" to content="index, follow".`,
      failedPages: noIndexPages.map(p => ({ id: p.id, url: p.url, detail: `Robots tag: ${p.robotsTag}` }))
    });
  }

  // Issue 3: Missing Meta Description (Evaluated on live 200 OK indexable pages)
  const missingMetaPages = crawledPages.filter(p => p.status === 200 && !p.isNoIndex && (!p.metaDesc || p.metaChars === 0));
  if (missingMetaPages.length > 0) {
    issues.push({
      id: 'missing-meta-desc',
      title: `${missingMetaPages.length} page${missingMetaPages.length > 1 ? 's are' : ' is'} missing a meta description`,
      desc: 'Without a meta description, search engines dynamically extract random body text which hurts CTR.',
      impact: 'Important',
      impactBadge: 'bg-amber-50 text-amber-700 border-amber-200',
      howToFix: 'Add a compelling, unique meta description between 120 and 155 characters that includes a clear call to action.',
      difficulty: 'EASY',
      impactLevel: 'HIGH',
      whatIsThis: 'A meta description is the 1-2 sentence preview shown under your URL on Google. A missing description forces Google to generate a random snippet from page text, which often looks disorganized and lowers conversions.',
      howDoIFix: `Add a <meta name="description" content="..."> tag with an engaging 130-155 character overview summarizing the core value proposition.`,
      failedPages: missingMetaPages.map(p => ({ id: p.id, url: p.url, detail: '0 characters (missing meta tag)' }))
    });
  }

  // Issue 3b: Meta Description Too Long (> 160 Chars)
  const longMetaPages = crawledPages.filter(p => p.status === 200 && p.metaChars > 160);
  if (longMetaPages.length > 0) {
    issues.push({
      id: 'meta-desc-too-long',
      title: `${longMetaPages.length} page${longMetaPages.length > 1 ? 's have' : ' has'} meta descriptions over 160 characters`,
      desc: 'Meta descriptions exceeding 160 characters are truncated by search engines with ellipses in search snippets.',
      impact: 'Minor',
      impactBadge: 'bg-slate-100 text-slate-700 border-slate-200',
      howToFix: 'Shorten meta description to 120-155 characters to ensure complete visibility in search results.',
      difficulty: 'EASY',
      impactLevel: 'LOW',
      whatIsThis: 'Search engine snippet displays truncate descriptions beyond approximately 960 pixels (roughly 155-160 characters).',
      howDoIFix: `Edit the <meta name="description"> tag to convey the core value proposition in 120-155 characters.`,
      failedPages: longMetaPages.map(p => ({ id: p.id, url: p.url, detail: `${p.metaChars} characters (exceeds 160 max)` }))
    });
  }

  // Issue 4: Title Tag Too Long (> 65 Chars)
  const longTitlePages = crawledPages.filter(p => p.status === 200 && p.titleChars > 65);
  if (longTitlePages.length > 0) {
    issues.push({
      id: 'title-too-long',
      title: `${longTitlePages.length} page${longTitlePages.length > 1 ? 's have' : ' has'} title tags over 65 characters`,
      desc: 'Title tags over 65 characters get truncated in search engine result pages (SERPs), reducing click-through rate.',
      impact: 'Important',
      impactBadge: 'bg-amber-50 text-amber-700 border-amber-200',
      howToFix: 'Shorten title tag to between 40-60 characters, placing primary high-intent keywords at the front.',
      difficulty: 'EASY',
      impactLevel: 'MEDIUM',
      whatIsThis: 'Search engines display approximately 60 to 65 characters of a page title on desktop and mobile. Titles that exceed this length get cut off with ellipses (...), preventing users from reading the full value proposition.',
      howDoIFix: `Shorten the <title> tag on the listed URLs to between 45 and 60 characters while keeping target focus keywords intact.`,
      failedPages: longTitlePages.map(p => ({ id: p.id, url: p.url, detail: `${p.titleChars} characters (exceeds recommended 65 max)` }))
    });
  }

  // Issue 5: Title Tag Too Short (< 30 Chars)
  const shortTitlePages = crawledPages.filter(p => p.status === 200 && p.titleChars > 0 && p.titleChars < 30);
  if (shortTitlePages.length > 0) {
    issues.push({
      id: 'title-too-short',
      title: `${shortTitlePages.length} page${shortTitlePages.length > 1 ? 's have' : ' has'} title tags under 30 characters`,
      desc: 'Short title tags miss valuable keyword opportunities and convey insufficient context to search engines.',
      impact: 'Minor',
      impactBadge: 'bg-slate-100 text-slate-700 border-slate-200',
      howToFix: 'Expand title tag to 40-60 characters incorporating primary service keywords and brand name.',
      difficulty: 'EASY',
      impactLevel: 'MEDIUM',
      whatIsThis: 'Title tags under 30 characters fail to take full advantage of Google SERP real estate and provide limited context about what the page offers.',
      howDoIFix: `Expand the page title with high-intent keywords, e.g., "${brand} — [Primary Solution & Target Audience]".`,
      failedPages: shortTitlePages.map(p => ({ id: p.id, url: p.url, detail: `${p.titleChars} characters (recommended 40-60)` }))
    });
  }

  // Issue 6: Canonicalised Away to Another URL (EXACTLY MATCHING USER SCREENSHOT 1)
  const canonicalisedPages = crawledPages.filter(p => p.isCanonicalised);
  if (canonicalisedPages.length > 0) {
    issues.push({
      id: 'canonicalised-pages',
      title: `${canonicalisedPages.length} page${canonicalisedPages.length > 1 ? 's are' : ' is'} canonicalised to another URL`,
      desc: 'The rel="canonical" tag points to a different URL, instructing Google not to index this specific page.',
      impact: 'Important',
      impactBadge: 'bg-amber-50 text-amber-700 border-amber-200',
      howToFix: 'Ensure canonical tags point to themselves unless the page is intentionally a duplicate or staging variant.',
      difficulty: 'EASY',
      impactLevel: 'HIGH',
      whatIsThis: 'A canonical tag tells search engines which version of a page is the master authority. When page A has a canonical pointing to page B, search engines consolidate all ranking signals into page B and exclude page A from search results.',
      howDoIFix: `If this URL is an independent page, update its <link rel="canonical"> tag to point directly to its own self URL.`,
      failedPages: canonicalisedPages.map(p => ({ id: p.id, url: p.url, detail: `Canonical points to: ${p.canonical}` }))
    });
  }

  // Issue 7: Multiple <h1> tags or Missing <h1>
  const multipleH1Pages = crawledPages.filter(p => p.h1Count > 1);
  if (multipleH1Pages.length > 0) {
    issues.push({
      id: 'multiple-h1',
      title: `${multipleH1Pages.length} page${multipleH1Pages.length > 1 ? 's contain' : ' contains'} multiple <h1> tags`,
      desc: 'Having multiple H1 tags creates ambiguity for search engines regarding the primary topic of the page.',
      impact: 'Minor',
      impactBadge: 'bg-slate-100 text-slate-700 border-slate-200',
      howToFix: 'Restructure headers so each page has exactly one main <h1> followed by <h2> and <h3> subheadings.',
      difficulty: 'EASY',
      impactLevel: 'MEDIUM',
      whatIsThis: 'The <h1> tag represents the primary semantic title of the content. Multiple H1 tags dilute semantic focus and disrupt document outline hierarchy.',
      howDoIFix: `Retain a single primary <h1> per page for the main headline, and convert secondary headings to <h2> tags.`,
      failedPages: multipleH1Pages.map(p => ({ id: p.id, url: p.url, detail: `${p.h1Count} <h1> tags detected` }))
    });
  }

  const missingH1Pages = livePages.filter(p => p.h1Count === 0);
  if (missingH1Pages.length > 0) {
    issues.push({
      id: 'missing-h1',
      title: `${missingH1Pages.length} page${missingH1Pages.length > 1 ? 's have' : ' has'} no H1 heading tag`,
      desc: 'Pages without an H1 tag lack semantic hierarchy, weakening topical authority in search algorithms.',
      impact: 'Important',
      impactBadge: 'bg-amber-50 text-amber-700 border-amber-200',
      howToFix: 'Add a single descriptive H1 heading at the top of each page content section.',
      difficulty: 'EASY',
      impactLevel: 'HIGH',
      whatIsThis: 'The H1 heading is a crucial semantic indicator for crawlers to understand page structure and user intent.',
      howDoIFix: `Wrap the page's primary headline in an H1 tag near the top of the body copy.`,
      failedPages: missingH1Pages.map(p => ({ id: p.id, url: p.url, detail: 'Zero H1 tags found' }))
    });
  }

  // Issue 8: Images Missing Descriptive Alt Text (MATCHES USER SCREENSHOT 2)
  const pagesWithMissingAlt = crawledPages.filter(p => p.missingAltCount > 0);
  const totalMissingAlt = crawledPages.reduce((acc, p) => acc + p.missingAltCount, 0);
  if (totalMissingAlt > 0) {
    issues.push({
      id: 'missing-alt-text',
      title: `${totalMissingAlt} image${totalMissingAlt > 1 ? 's are' : ' is'} missing descriptive alt text`,
      desc: 'Image search crawlers and screen readers cannot understand image context without descriptive alt attributes.',
      impact: 'Minor',
      impactBadge: 'bg-slate-100 text-slate-700 border-slate-200',
      howToFix: 'Add specific, descriptive alt attributes explaining the subject matter and intent of each image.',
      difficulty: 'EASY',
      impactLevel: 'LOW',
      whatIsThis: 'The alt attribute provides alternative text for search engines and accessibility tools. Missing alt text deprives your site of image search traffic and creates ADA accessibility violations.',
      howDoIFix: `Inspect image tags on the affected pages and add descriptive alt tags like alt="${brand} service architecture overview".`,
      failedPages: pagesWithMissingAlt.map(p => ({ id: p.id, url: p.url, detail: `${p.missingAltCount} images missing alt attributes` }))
    });
  }

  // Issue 9: Thin Content (< 300 words) — Exclude utility/auth/legal/booking paths & noindex pages
  const utilityPathRegex = /\/(?:login|signin|sign-in|signup|sign-up|register|cart|checkout|book|booking|experts|contact|contact-us|privacy|privacy-policy|terms|terms-and-conditions|terms-of-service|legal|disclaimer|auth|forgot-password|reset-password|account|dashboard)\b/i;
  const thinPages = crawledPages.filter(p => p.wordCount < 300 && p.status === 200 && !p.isNoIndex && !utilityPathRegex.test(p.url));
  if (thinPages.length > 0) {
    issues.push({
      id: 'thin-content',
      title: `${thinPages.length} page${thinPages.length > 1 ? 's have' : ' has'} thin content (under 300 words)`,
      desc: 'Pages with less than 300 words are vulnerable to quality penalties and struggle to rank for competitive keywords.',
      impact: 'Minor',
      impactBadge: 'bg-slate-100 text-slate-700 border-slate-200',
      howToFix: 'Expand page copy with comprehensive value propositions, FAQs, testimonials, and detailed service descriptions.',
      difficulty: 'MEDIUM',
      impactLevel: 'MEDIUM',
      whatIsThis: 'Search engines prefer in-depth, authoritative content that thoroughly answers user questions. Thin pages with minimal text often get deemed low-quality or supplemental.',
      howDoIFix: `Enrich these pages with contextual explanations, feature breakdowns, and structured Q&A sections.`,
      failedPages: thinPages.map(p => ({ id: p.id, url: p.url, detail: `${p.wordCount} words (minimum recommended: 300)` }))
    });
  }

  // Issue 10: Missing Schema.org Structured Data
  const missingSchemaPages = livePages.filter(p => p.schemaTypes.length === 0 || (p.schemaTypes.length === 1 && p.schemaTypes[0] === 'WebPage'));
  if (missingSchemaPages.length > 0) {
    issues.push({
      id: 'missing-schema',
      title: `${missingSchemaPages.length} page${missingSchemaPages.length > 1 ? 's lack' : ' lacks'} structured JSON-LD schema`,
      desc: 'Structured data enables rich snippets in Google SERPs and powers entity citation in AI Search (Perplexity, ChatGPT, Claude).',
      impact: 'Minor',
      impactBadge: 'bg-blue-50 text-blue-700 border-blue-200',
      howToFix: 'Inject Schema.org JSON-LD definitions (Organization, Service, FAQPage, Article) into the page <head>.',
      difficulty: 'MEDIUM',
      impactLevel: 'HIGH',
      whatIsThis: 'Structured data in JSON-LD format gives search algorithms explicit semantic meaning about your company, products, and services.',
      howDoIFix: `Add a <script type="application/ld+json"> tag into the <head> defining Organization or Service schema.`,
      failedPages: missingSchemaPages.map(p => ({ id: p.id, url: p.url, detail: 'No explicit Organization or Service JSON-LD found' }))
    });
  }

  // Issue 11: Duplicate Page Titles Across URLs (Clustered by Shared Title)
  const titleGroups = new Map<string, typeof crawledPages>();
  for (const p of crawledPages) {
    if (p.status === 200 && p.title && p.titleChars > 0) {
      const norm = p.title.toLowerCase().trim();
      if (!titleGroups.has(norm)) titleGroups.set(norm, []);
      titleGroups.get(norm)!.push(p);
    }
  }
  const duplicateTitlePages: { id: string; url: string; detail: string }[] = [];
  const duplicateTitleClusters: {
    sharedContent: string;
    count: number;
    pages: { id: string; url: string; detail?: string }[];
  }[] = [];

  titleGroups.forEach((pages) => {
    if (pages.length > 1) {
      const sampleTitle = pages[0].title;
      pages.forEach(p => duplicateTitlePages.push({ id: p.id, url: p.url, detail: `Shared title across ${pages.length} URLs` }));
      duplicateTitleClusters.push({
        sharedContent: sampleTitle,
        count: pages.length,
        pages: pages.map(p => ({
          id: p.id,
          url: p.url,
          detail: `Shared Title: "${sampleTitle}"`
        }))
      });
    }
  });
  duplicateTitleClusters.sort((a, b) => b.count - a.count);

  if (duplicateTitlePages.length > 0) {
    issues.push({
      id: 'duplicate-titles',
      title: `${duplicateTitlePages.length} page${duplicateTitlePages.length > 1 ? 's have' : ' has'} duplicate title tags`,
      desc: 'Duplicate title tags cause search engines to cannibalize keywords between identical pages rather than ranking them individually.',
      impact: 'Important',
      impactBadge: 'bg-amber-50 text-amber-700 border-amber-200',
      howToFix: 'Assign distinct, descriptive title tags to each page reflecting its specific purpose.',
      difficulty: 'EASY',
      impactLevel: 'HIGH',
      whatIsThis: 'Every indexable page should represent a unique intent. Duplicate titles confuse search crawlers and dilute topical relevance.',
      howDoIFix: 'Customize the <title> tag on each URL listed below to ensure 100% unique title copy.',
      failedPages: duplicateTitlePages,
      groups: duplicateTitleClusters
    });
  }

  // Issue 12: Duplicate Meta Descriptions (Clustered by Exact Matching Snippet)
  const descGroups = new Map<string, typeof crawledPages>();
  for (const p of crawledPages) {
    if (p.status === 200 && p.metaDesc && p.metaChars > 25) {
      const norm = p.metaDesc.toLowerCase().trim();
      if (!descGroups.has(norm)) descGroups.set(norm, []);
      descGroups.get(norm)!.push(p);
    }
  }
  const duplicateDescPages: { id: string; url: string; detail: string }[] = [];
  const duplicateDescClusters: {
    sharedContent: string;
    count: number;
    pages: { id: string; url: string; detail?: string }[];
  }[] = [];

  descGroups.forEach((pages) => {
    if (pages.length > 1) {
      const sampleDesc = pages[0].metaDesc;
      pages.forEach(p => duplicateDescPages.push({ id: p.id, url: p.url, detail: `Shared description across ${pages.length} URLs` }));
      duplicateDescClusters.push({
        sharedContent: sampleDesc,
        count: pages.length,
        pages: pages.map(p => ({
          id: p.id,
          url: p.url,
          detail: `Shared description: "${sampleDesc.slice(0, 90)}${sampleDesc.length > 90 ? '...' : ''}"`
        }))
      });
    }
  });
  duplicateDescClusters.sort((a, b) => b.count - a.count);

  if (duplicateDescPages.length > 0) {
    issues.push({
      id: 'duplicate-meta-desc',
      title: `${duplicateDescPages.length} page${duplicateDescPages.length > 1 ? 's have' : ' has'} duplicate meta descriptions`,
      desc: 'Duplicate meta descriptions reduce SERP CTR because searchers cannot distinguish the unique value of each page.',
      impact: 'Minor',
      impactBadge: 'bg-slate-100 text-slate-700 border-slate-200',
      howToFix: 'Craft unique meta descriptions tailored to the specific content and call to action of each page.',
      difficulty: 'EASY',
      impactLevel: 'MEDIUM',
      whatIsThis: 'When search engines encounter identical meta descriptions across multiple URLs, they frequently ignore the tag and dynamically generate snippets instead.',
      howDoIFix: 'Write distinct 130-155 character descriptions for each affected URL.',
      failedPages: duplicateDescPages,
      groups: duplicateDescClusters
    });
  }

  // Issue 13: Missing Canonical Tag (Informational Best Practice)
  const missingCanonicalPages = crawledPages.filter(p => p.status === 200 && !p.canonical);
  if (missingCanonicalPages.length > 0) {
    issues.push({
      id: 'missing-canonical',
      title: `${missingCanonicalPages.length} page${missingCanonicalPages.length > 1 ? 's lack' : ' lacks'} an explicit canonical tag`,
      desc: 'Pages without an explicit rel="canonical" tag default to their URL path. Adding a self-referencing canonical provides full defense against URL query string variations.',
      impact: 'Minor',
      impactBadge: 'bg-slate-100 text-slate-700 border-slate-200',
      howToFix: 'Add a self-referential <link rel="canonical" href="..."> tag to every indexable page.',
      difficulty: 'EASY',
      impactLevel: 'LOW',
      whatIsThis: 'A self-referencing canonical tag protects your page from URL parameter duplication, trailing slash conflicts, and protocol splits (http/https). In Sitefire and SoloSpider, canonical status is tracked per-page in the Audited Pages table.',
      howDoIFix: 'Insert <link rel="canonical" href="https://yourdomain.com/exact-path"> into the <head> of the listed pages.',
      failedPages: missingCanonicalPages.map(p => ({ id: p.id, url: p.url, detail: 'No canonical link found in HTML (Google uses default URL)' }))
    });
  }

  // Issue 14: Slow Server Response Time (> 2000ms)
  const slowPages = crawledPages.filter(p => p.loadTimeMs > 2000);
  if (slowPages.length > 0) {
    issues.push({
      id: 'slow-response',
      title: `${slowPages.length} page${slowPages.length > 1 ? 's have' : ' has'} slow server response times (> 2.0s)`,
      desc: 'High Time-to-First-Byte (TTFB) degrades Core Web Vitals, increases bounce rates, and lowers crawler efficiency.',
      impact: 'Minor',
      impactBadge: 'bg-amber-50 text-amber-700 border-amber-200',
      howToFix: 'Optimize server-side caching, enable CDN edge delivery (Cloudflare/CloudFront), and minimize database query latency.',
      difficulty: 'MEDIUM',
      impactLevel: 'HIGH',
      whatIsThis: 'TTFB measures the duration from crawler connection initiation to the first byte of response data. Google recommends TTFB under 800ms.',
      howDoIFix: 'Implement edge page caching and optimize server infrastructure.',
      failedPages: slowPages.map(p => ({ id: p.id, url: p.url, detail: `Server response time: ${p.loadTimeMs}ms` }))
    });
  }

  // Missing <title>
  const missingTitlePages = crawledPages.filter(p => p.status === 200 && p.titleChars === 0);
  if (missingTitlePages.length > 0) {
    issues.push({
      id: 'missing-title',
      title: `${missingTitlePages.length} page${missingTitlePages.length > 1 ? 's are' : ' is'} missing a <title> tag`,
      desc: 'Pages without a title tag show a URL or auto-generated text in search results.',
      impact: 'Critical',
      impactBadge: 'bg-red-50 text-red-700 border-red-200',
      howToFix: 'Add a unique, descriptive <title> of 40-60 characters to each page.',
      difficulty: 'EASY',
      impactLevel: 'HIGH',
      whatIsThis: 'The <title> tag is the headline shown in search results and browser tabs. It is one of the strongest on-page relevance signals.',
      howDoIFix: 'Add a <title> element inside the <head> of each listed page.',
      failedPages: missingTitlePages.map(p => ({ id: p.id, url: p.url, detail: 'No <title> tag found' }))
    });
  }

  // HTTPS: checked against the final URL each page was actually served from
  const insecurePages = livePages.filter(p => !(p.finalUrl || p.url).startsWith('https://'));
  const httpsReachable = livePages.some(p => (p.finalUrl || p.url).startsWith('https://') && p.status > 0 && p.status < 400);
  if (insecurePages.length > 0 || !httpsReachable) {
    issues.push({
      id: 'https-security',
      title: insecurePages.length > 0
        ? `${insecurePages.length} page${insecurePages.length > 1 ? 's are' : ' is'} not served over HTTPS`
        : 'No page could be loaded successfully over HTTPS',
      desc: 'Pages must be served over a valid TLS connection to protect visitors and keep positive ranking signals.',
      impact: 'Critical',
      impactBadge: 'bg-red-50 text-red-700 border-red-200',
      howToFix: 'Install a valid SSL certificate and redirect all HTTP traffic to HTTPS.',
      difficulty: 'MEDIUM',
      impactLevel: 'HIGH',
      whatIsThis: 'HTTPS is a confirmed Google ranking factor and guarantees transport-layer encryption between visitors and your origin server.',
      howDoIFix: 'Configure your host or CDN to serve every page over HTTPS with a valid certificate.',
      failedPages: insecurePages.map(p => ({ id: p.id, url: p.url, detail: `Served from ${p.finalUrl || p.url}` }))
    });
  } else {
    issues.push({
      id: 'https-security',
      title: 'All crawled pages were served over HTTPS',
      desc: 'Every crawled page loaded over a secure TLS connection.',
      impact: 'Passed',
      impactBadge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      howToFix: 'No action needed.',
      difficulty: 'EASY',
      impactLevel: 'HIGH',
      whatIsThis: 'HTTPS is a confirmed Google ranking factor and guarantees transport-layer encryption between visitors and your origin server.',
      howDoIFix: 'Maintain automated SSL certificate renewals.',
      failedPages: []
    });
  }

  // Mobile viewport: checked per page
  const noViewportPages = crawledPages.filter(p => p.status === 200 && p.hasViewport === false);
  if (noViewportPages.length > 0) {
    issues.push({
      id: 'mobile-viewport',
      title: `${noViewportPages.length} page${noViewportPages.length > 1 ? 's are' : ' is'} missing a mobile viewport meta tag`,
      desc: 'Without <meta name="viewport">, mobile browsers render the page at desktop width.',
      impact: 'Important',
      impactBadge: 'bg-amber-50 text-amber-700 border-amber-200',
      howToFix: 'Add <meta name="viewport" content="width=device-width, initial-scale=1"> to the <head>.',
      difficulty: 'EASY',
      impactLevel: 'HIGH',
      whatIsThis: 'Google uses mobile-first indexing. A responsive viewport is essential for mobile usability.',
      howDoIFix: 'Add the viewport meta tag to the shared page template.',
      failedPages: noViewportPages.map(p => ({ id: p.id, url: p.url, detail: 'No viewport meta tag found' }))
    });
  } else {
    issues.push({
      id: 'mobile-viewport',
      title: 'Mobile viewport meta tag found on all crawled pages',
      desc: 'The viewport tag ensures proper rendering on mobile and tablet displays.',
      impact: 'Passed',
      impactBadge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      howToFix: 'No action needed.',
      difficulty: 'EASY',
      impactLevel: 'HIGH',
      whatIsThis: 'Google uses mobile-first indexing. A responsive viewport is essential for mobile usability.',
      howDoIFix: 'Keep the viewport meta tag standard.',
      failedPages: []
    });
  }

  const healthy200Pages = crawledPages.filter(p => p.status === 200);
  if (healthy200Pages.length === crawledPages.length) issues.push({
    id: 'http-200-health',
    title: `${healthy200Pages.length} of ${crawledPages.length} pages verified with 200 OK HTTP status`,
    desc: 'The web server promptly responds with standard 200 OK headers, confirming origin availability and crawl accessibility.',
    impact: 'Passed',
    impactBadge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    howToFix: 'No action needed. Server routing is healthy.',
    difficulty: 'EASY',
    impactLevel: 'HIGH',
    whatIsThis: 'HTTP 200 signifies that the request succeeded and the resource was delivered cleanly to the client.',
    howDoIFix: 'Maintain origin server uptime and low latency.',
    failedPages: []
  });

  // Calculate Overall SEO Score based on REAL defect counts
  let seoScore = 100;
  const criticalCount = issues.filter(i => i.impact === 'Critical').length;
  const importantCount = issues.filter(i => i.impact === 'Important').length;
  const minorCount = issues.filter(i => i.impact === 'Minor').length;
  const passedCount = issues.filter(i => i.impact === 'Passed').length;

  seoScore -= criticalCount * 12;
  seoScore -= importantCount * 6;
  seoScore -= minorCount * 2;
  seoScore = Math.max(0, Math.min(100, seoScore));

  const crawlHealth = Math.round((healthy200Pages.length / crawledPages.length) * 100);

  return {
    domain,
    brandName: brand,
    crawlLimit: targetLimit,
    totalPagesAudited: crawledPages.length,
    crawlHealth,
    seoScore,
    crawledAt: new Date().toISOString(),
    pages: crawledPages,
    issues,
    summary: {
      criticalCount,
      importantCount,
      minorCount,
      passedCount
    }
  };
}

