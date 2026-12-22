import { assertOwnDomain } from '@/lib/accountRules';
import { NextRequest, NextResponse } from 'next/server';
import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';
import { requirePaidUser, readJson, badRequest, errorResponse, rateLimit, normalizeDomain } from '@/lib/guards';
import { safeFetch } from '@/lib/safeFetch';

/**
 * Drafts an /llms.txt for the user's site. Content comes from the user's own summary and
 * services, optionally expanded by AI; reference links are only included when the page
 * actually responds on the user's domain. No boilerplate claims are added.
 */

const notConfigured = () =>
  NextResponse.json({ success: false, error: 'AI analysis is not configured yet', notConfigured: true }, { status: 503 });
const aiFailed = () => NextResponse.json({ success: false, error: 'AI analysis failed. Please try again.' }, { status: 502 });

const str = (v: unknown, max = 300) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
/** One line of markdown-safe text: no newlines or leading heading/quote markers. */
const line = (v: unknown, max = 400) => str(v, max).replace(/[\r\n]+/g, ' ').replace(/^[#>\-*\s]+/, '');

type Capability = { name: string; desc: string };
type Qa = { q: string; a: string };

const CANDIDATE_PAGES = [
  { path: '/about', label: 'About' },
  { path: '/pricing', label: 'Pricing' },
  { path: '/products', label: 'Products' },
  { path: '/services', label: 'Services' },
  { path: '/docs', label: 'Documentation' },
  { path: '/blog', label: 'Blog' },
  { path: '/faq', label: 'FAQ' },
  { path: '/contact', label: 'Contact' }
];

async function existingPages(domain: string) {
  const checks = await Promise.all(
    CANDIDATE_PAGES.map(async (p) => {
      try {
        const res = await safeFetch(`https://${domain}${p.path}`, {
          headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RankMonkBot/1.0)' },
          signal: AbortSignal.timeout(4000)
        });
        res.body?.cancel().catch(() => {});
        return res.ok ? p : null;
      } catch {
        return null;
      }
    })
  );
  return checks.filter((p): p is (typeof CANDIDATE_PAGES)[number] => !!p);
}

export async function POST(req: NextRequest) {
  try {
    const g = await requirePaidUser();
    if (g.response) return g.response;
    const limited = rateLimit(`aeo-llmstxt:${g.user.email}`, 20, 60_000);
    if (limited) return limited;

    const body = await readJson(req);
    if (!body) return badRequest('Invalid request body');

    const cleanDomain = normalizeDomain(body.domain);

    const notOwn = assertOwnDomain(g.user, cleanDomain);

    if (notOwn) return notOwn;
    if (!cleanDomain) return badRequest('A valid domain is required');
    const cleanBrand = line(body.brandName, 120);
    if (!cleanBrand) return badRequest('Brand name is required');
    const industry = line(body.industry, 160);
    const targetMarket = line(body.targetMarket, 120);
    const userSummary = line(body.summary, 600);
    const userServices: Capability[] = Array.isArray(body.services)
      ? body.services
          .filter((s: any) => s && typeof s === 'object')
          .map((s: any) => ({ name: line(s.name || s.title, 120), desc: line(s.desc || s.description, 300) }))
          .filter((s: Capability) => s.name)
          .slice(0, 12)
      : [];

    const token = process.env.AWS_BEARER_TOKEN_BEDROCK || process.env.VITE_BEDROCK_API_KEY;
    if (!token && !userSummary) return notConfigured();

    let summary = userSummary;
    let capabilities: Capability[] = userServices;
    let audience = '';
    let qa: Qa[] = [];
    let aiUsed = false;

    if (token) {
      try {
        process.env.AWS_BEARER_TOKEN_BEDROCK = token;
        const client = new BedrockRuntimeClient({ region: 'us-east-1' });
        const prompt = `Draft metadata for an /llms.txt file.
Brand: ${JSON.stringify(cleanBrand)}
Domain: ${JSON.stringify(cleanDomain)}
Industry: ${JSON.stringify(industry || 'not specified')}
Target market: ${JSON.stringify(targetMarket || 'not specified')}
Owner-provided summary: ${JSON.stringify(userSummary || 'none')}
Owner-provided services: ${JSON.stringify(userServices)}

Rules: be factual and plain. Do not invent awards, certifications, SLAs, statistics, customers or prices.
If you don't know something about this brand, keep it general or leave the list shorter. Prefer the owner-provided information.

Return ONLY a JSON object:
{
  "summary": "1-2 sentences describing what ${cleanBrand} does",
  "capabilities": [ { "name": "...", "desc": "1 sentence" } ],
  "targetAudience": "who it is for",
  "qa": [ { "q": "What is ${cleanBrand}?", "a": "..." }, { "q": "Who is ${cleanBrand} for?", "a": "..." } ]
}`;
        const res = await client.send(
          new ConverseCommand({
            modelId: 'us.anthropic.claude-haiku-4-5-20251001-v1:0',
            messages: [{ role: 'user', content: [{ text: prompt }] }],
            inferenceConfig: { maxTokens: 1200, temperature: 0.2 }
          })
        );
        const text = res.output?.message?.content?.[0]?.text?.trim() || '';
        const match = text.match(/\{[\s\S]*\}/);
        if (match) {
          const parsed = JSON.parse(match[0]);
          if (!userSummary && parsed.summary) summary = line(parsed.summary, 600);
          if (!userServices.length && Array.isArray(parsed.capabilities)) {
            capabilities = parsed.capabilities
              .filter((c: any) => c && typeof c === 'object')
              .map((c: any) => ({ name: line(c.name, 120), desc: line(c.desc || c.description, 300) }))
              .filter((c: Capability) => c.name)
              .slice(0, 8);
          }
          audience = line(parsed.targetAudience, 300);
          if (Array.isArray(parsed.qa)) {
            qa = parsed.qa
              .filter((x: any) => x && typeof x === 'object')
              .map((x: any) => ({ q: line(x.q, 200), a: line(x.a, 600) }))
              .filter((x: Qa) => x.q && x.a)
              .slice(0, 6);
          }
          aiUsed = true;
        }
      } catch (aiErr) {
        console.warn('[LLMs.txt] Bedrock error', (aiErr as Error).name);
      }
      if (!aiUsed && !userSummary) return aiFailed();
    }

    const pages = await existingPages(cleanDomain);

    const sections: string[] = [`# ${cleanBrand}`, ''];
    if (summary) sections.push(`> ${summary}`, '');
    const facts = [
      `- Website: https://${cleanDomain}`,
      industry ? `- Industry: ${industry}` : '',
      targetMarket ? `- Market: ${targetMarket}` : '',
      audience ? `- Audience: ${audience}` : ''
    ].filter(Boolean);
    sections.push('## About', ...facts, '');
    if (capabilities.length) {
      sections.push('## Products & Services', ...capabilities.map((c) => (c.desc ? `- **${c.name}**: ${c.desc}` : `- **${c.name}**`)), '');
    }
    sections.push('## Key Pages', `- [Home](https://${cleanDomain}/)`, ...pages.map((p) => `- [${p.label}](https://${cleanDomain}${p.path})`), '');
    const llmsTxtContent = sections.join('\n');

    const jsonLd = JSON.stringify(
      {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        name: cleanBrand,
        url: `https://${cleanDomain}`,
        ...(summary ? { description: summary } : {}),
        ...(targetMarket ? { areaServed: targetMarket } : {})
      },
      null,
      2
    );

    const fullParts = [llmsTxtContent, '## Organization (JSON-LD)', '```json', jsonLd, '```', ''];
    if (qa.length) {
      fullParts.push('## Frequently Asked Questions', ...qa.flatMap((x) => [`### ${x.q}`, x.a, '']));
    }
    const llmsFullTxtContent = fullParts.join('\n');

    return NextResponse.json({
      success: true,
      ...(aiUsed ? { estimated: true, method: 'ai-generated' } : { method: 'user-provided' }),
      data: {
        domain: cleanDomain,
        brandName: cleanBrand,
        llmsTxt: llmsTxtContent,
        llmsFullTxt: llmsFullTxtContent,
        verifiedPages: pages.map((p) => p.path),
        aiGenerated: aiUsed,
        reviewRequired: aiUsed,
        suggestedPath: '/llms.txt',
        generatedAt: new Date().toISOString()
      }
    });
  } catch (err) {
    return errorResponse(err);
  }
}
