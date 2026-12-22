import { assertOwnDomain } from '@/lib/accountRules';
import { NextRequest, NextResponse } from 'next/server';
import { requirePaidUser, readJson, badRequest, errorResponse, rateLimit, normalizeDomain } from '@/lib/guards';
import { safeFetch } from '@/lib/safeFetch';

/**
 * Live AI-crawler readiness check. Everything reported here comes from the site's own
 * robots.txt, llms.txt and homepage HTML; nothing is estimated.
 */

type BotStatus = 'Allowed' | 'Blocked' | 'Partial' | 'Unknown';

interface BotAudit {
  name: string;
  userAgent: string;
  owner: string;
  purpose: string;
  status: BotStatus;
  matchedGroup: string | null;
  directive: string;
}

interface RobotsGroup {
  agents: string[];
  rules: { type: 'allow' | 'disallow'; path: string }[];
}

const BOTS: { name: string; tokens: string[]; userAgent: string; owner: string; purpose: string }[] = [
  { name: 'GPTBot', tokens: ['gptbot'], userAgent: 'GPTBot', owner: 'OpenAI', purpose: 'Crawls pages that may be used by OpenAI models' },
  { name: 'OAI-SearchBot', tokens: ['oai-searchbot'], userAgent: 'OAI-SearchBot', owner: 'OpenAI', purpose: 'Surfaces sites in ChatGPT search results' },
  { name: 'ClaudeBot', tokens: ['claudebot', 'anthropic-ai'], userAgent: 'ClaudeBot', owner: 'Anthropic', purpose: 'Crawls pages that may be used by Claude models' },
  { name: 'PerplexityBot', tokens: ['perplexitybot'], userAgent: 'PerplexityBot', owner: 'Perplexity AI', purpose: 'Indexes pages for Perplexity answers' },
  { name: 'Google-Extended', tokens: ['google-extended'], userAgent: 'Google-Extended', owner: 'Google', purpose: 'Controls use of content for Gemini and Vertex AI' },
  { name: 'Bytespider', tokens: ['bytespider'], userAgent: 'Bytespider', owner: 'ByteDance', purpose: 'Crawls pages for ByteDance AI products' },
  { name: 'CCBot', tokens: ['ccbot'], userAgent: 'CCBot', owner: 'Common Crawl', purpose: 'Open web corpus used to train many models' }
];

const UA = 'Mozilla/5.0 (compatible; RankMonkBot/1.0)';
const MAX_BYTES = 2_000_000;

/** Groups consecutive User-agent lines with the Allow/Disallow rules that follow them (RFC 9309). */
function parseRobots(txt: string): RobotsGroup[] {
  const groups: RobotsGroup[] = [];
  let current: RobotsGroup | null = null;
  let lastWasAgent = false;
  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim();
    if (!line) continue;
    const idx = line.indexOf(':');
    if (idx < 0) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const value = line.slice(idx + 1).trim();
    if (key === 'user-agent') {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else if (key === 'allow' || key === 'disallow') {
      if (current) current.rules.push({ type: key, path: value });
      lastWasAgent = false;
    } else {
      lastWasAgent = false;
    }
  }
  return groups;
}

const TECHNICAL_SEGMENTS = new Set([
  'api', 'cdn-cgi', '_next', 'static', 'assets', 'admin', 'wp-admin', 'wp-includes', 'wp-json', 'wp-login.php',
  'administrator', 'cart', 'checkout', 'account', 'accounts', 'my-account', 'login', 'logout', 'signin', 'sign-in',
  'signup', 'sign-up', 'register', 'auth', 'oauth', 'search', 'private', 'tmp', 'temp', 'cgi-bin', 'internal',
  'dashboard', 'settings', 'user', 'users', 'profile', 'basket', 'order', 'orders', 'feed', 'preview', 'draft',
  'drafts', 'trackback', 'xmlrpc.php', 'graphql', '.well-known', 'embed', 'out', 'redirect', 'go', 'share'
]);

/** True for disallow paths that only hide technical/private areas (or query/file patterns), not content sections. */
function isTechnicalPath(path: string): boolean {
  if (/[?=&]/.test(path)) return true; // query-string patterns
  if (/\*\.[a-z0-9]+\$?$/i.test(path)) return true; // file-type patterns like /*.json$
  const first = path.replace(/^\/+/, '').replace(/^\*+\/?/, '').split(/[/*$]/)[0].toLowerCase();
  if (!first) return false;
  return TECHNICAL_SEGMENTS.has(first) || first.startsWith('_') || first.startsWith('wp-');
}

/** Blocked when the whole site is disallowed; Partial only when real content sections are disallowed. */
function evaluateBot(groups: RobotsGroup[], tokens: string[]): { status: BotStatus; matchedGroup: string | null; directive: string } {
  let matched = groups.filter((g) => g.agents.some((a) => tokens.includes(a)));
  let matchedGroup: string | null = matched.length ? matched[0].agents.find((a) => tokens.includes(a)) || null : null;
  if (!matched.length) {
    matched = groups.filter((g) => g.agents.includes('*'));
    matchedGroup = matched.length ? '*' : null;
  }
  if (!matched.length) return { status: 'Allowed', matchedGroup: null, directive: 'No matching rules (allowed by default)' };

  const rules = matched.flatMap((g) => g.rules);
  const disallows = rules.filter((r) => r.type === 'disallow' && r.path !== '');
  const directive =
    rules.map((r) => `${r.type === 'allow' ? 'Allow' : 'Disallow'}: ${r.path}`).slice(0, 12).join('\n') || 'No rules in group';

  const wholeSite = disallows.some((r) => r.path === '/' || r.path === '/*');
  const rootAllowed = rules.some((r) => r.type === 'allow' && (r.path === '/' || r.path === '/*'));
  if (wholeSite && !rootAllowed) return { status: 'Blocked', matchedGroup, directive };
  // Narrow technical/private disallows (/api/, /cdn-cgi/, /admin, ...) don't limit AI visibility.
  if (disallows.some((r) => !isTechnicalPath(r.path))) return { status: 'Partial', matchedGroup, directive };
  return { status: 'Allowed', matchedGroup, directive };
}

async function fetchText(url: string): Promise<{ ok: boolean; status: number; text: string; contentType: string } | null> {
  try {
    const res = await safeFetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(6000) });
    const text = res.ok ? (await res.text()).slice(0, MAX_BYTES) : '';
    return { ok: res.ok, status: res.status, text, contentType: res.headers.get('content-type') || '' };
  } catch {
    return null;
  }
}

function collectSchemaTypes(html: string): Set<string> {
  const types = new Set<string>();
  const visit = (node: any) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) return node.forEach(visit);
    const t = node['@type'];
    if (typeof t === 'string') types.add(t.toLowerCase());
    else if (Array.isArray(t)) t.forEach((x) => typeof x === 'string' && types.add(x.toLowerCase()));
    for (const v of Object.values(node)) if (v && typeof v === 'object') visit(v);
  };
  const re = /<script[^>]*type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    try {
      visit(JSON.parse(m[1].trim()));
    } catch {
      // ignore malformed JSON-LD blocks
    }
  }
  return types;
}

export async function POST(req: NextRequest) {
  try {
    const g = await requirePaidUser();
    if (g.response) return g.response;
    const limited = rateLimit(`aeo-crawler:${g.user.email}`, 20, 60_000);
    if (limited) return limited;

    const body = await readJson(req);
    if (!body) return badRequest('Invalid request body');
    const cleanDomain = normalizeDomain(body.domain);
    const notOwn = assertOwnDomain(g.user, cleanDomain);
    if (notOwn) return notOwn;
    if (!cleanDomain) return badRequest('A valid domain is required');
    const brandName = typeof body.brandName === 'string' ? body.brandName.trim().slice(0, 120) : '';

    const [robots, llms, home] = await Promise.all([
      fetchText(`https://${cleanDomain}/robots.txt`),
      fetchText(`https://${cleanDomain}/llms.txt`),
      fetchText(`https://${cleanDomain}/`)
    ]);

    // robots.txt: 404 means everything is allowed; a failed fetch means we can't tell.
    const robotsKnown = !!robots && (robots.ok || robots.status === 404 || robots.status === 410);
    const groups = robots?.ok ? parseRobots(robots.text) : [];

    const aiBots: BotAudit[] = BOTS.map((b) => {
      if (!robotsKnown) {
        return { name: b.name, userAgent: b.userAgent, owner: b.owner, purpose: b.purpose, status: 'Unknown', matchedGroup: null, directive: 'robots.txt could not be fetched' };
      }
      const r = robots!.ok ? evaluateBot(groups, b.tokens) : { status: 'Allowed' as BotStatus, matchedGroup: null, directive: 'No robots.txt (allowed by default)' };
      return { name: b.name, userAgent: b.userAgent, owner: b.owner, purpose: b.purpose, ...r };
    });

    // llms.txt: must be a real text file, not an HTML page served for every path.
    const llmsText = llms?.ok ? llms.text : '';
    const llmsDetected = !!llmsText && !/text\/html/i.test(llms!.contentType) && !/^\s*<(!doctype|html)/i.test(llmsText);
    const headings = llmsDetected
      ? llmsText.split(/\r?\n/).filter((l) => /^#{1,3}\s+\S/.test(l)).map((l) => l.replace(/^#+\s+/, '').trim()).slice(0, 30)
      : [];
    const llmsTxtStatus = {
      detected: llmsDetected,
      url: `https://${cleanDomain}/llms.txt`,
      sizeBytes: llmsDetected ? Buffer.byteLength(llmsText, 'utf8') : 0,
      sectionsFound: headings,
      recommendation: llmsDetected
        ? 'llms.txt was found on the root domain.'
        : `No llms.txt found. Consider publishing one at https://${cleanDomain}/llms.txt.`
    };

    // Structured data signals from the homepage HTML.
    let technicalGeoMetrics: { name: string; status: 'Found' | 'Missing' | 'Unknown'; description: string }[];
    if (home?.ok && home.text) {
      const types = collectSchemaTypes(home.text);
      const has = (...names: string[]) => names.filter((n) => types.has(n.toLowerCase()));
      const row = (name: string, names: string[], missing: string) => {
        const found = has(...names);
        return {
          name,
          status: (found.length ? 'Found' : 'Missing') as 'Found' | 'Missing',
          description: found.length ? `Found on homepage: ${found.join(', ')}` : missing
        };
      };
      const canonical = /<link[^>]+rel=["']?canonical["']?[^>]*>/i.test(home.text);
      technicalGeoMetrics = [
        {
          name: 'JSON-LD structured data',
          status: types.size ? 'Found' : 'Missing',
          description: types.size ? `Types on homepage: ${Array.from(types).slice(0, 12).join(', ')}` : 'No JSON-LD blocks found on the homepage.'
        },
        row('Organization schema', ['Organization', 'Corporation', 'LocalBusiness', 'OnlineStore', 'Brand'], 'No Organization/LocalBusiness markup on the homepage.'),
        row('Product / Service schema', ['Product', 'Service', 'SoftwareApplication', 'Offer'], 'No Product, Service or SoftwareApplication markup on the homepage.'),
        row('FAQPage schema', ['FAQPage'], 'No FAQPage markup on the homepage.'),
        row('WebSite schema', ['WebSite'], 'No WebSite markup on the homepage.'),
        {
          name: 'Canonical tag',
          status: canonical ? 'Found' : 'Missing',
          description: canonical ? 'Homepage declares a canonical URL.' : 'No <link rel="canonical"> on the homepage.'
        }
      ];
    } else {
      technicalGeoMetrics = [{ name: 'Homepage structured data', status: 'Unknown', description: 'The homepage could not be fetched, so structured data was not checked.' }];
    }

    const allowedCount = aiBots.filter((b) => b.status === 'Allowed').length;
    const overallCrawlerReadiness = robotsKnown
      ? Math.round((allowedCount / aiBots.length) * 70 + (llmsDetected ? 30 : 0))
      : null;

    return NextResponse.json({
      success: true,
      data: {
        domain: cleanDomain,
        brandName,
        robotsTxtFound: !!robots?.ok,
        robotsTxtFetched: robotsKnown,
        aiBots,
        allowedBots: allowedCount,
        totalBots: aiBots.length,
        llmsTxtStatus,
        technicalGeoMetrics,
        overallCrawlerReadiness,
        method: 'live-check',
        testedAt: new Date().toISOString()
      }
    });
  } catch (err) {
    return errorResponse(err);
  }
}
