import { assertOwnDomain } from '@/lib/accountRules';
import { NextRequest, NextResponse } from 'next/server';
import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';
import { requirePaidUser, badRequest, errorResponse, rateLimit, normalizeDomain } from '@/lib/guards';

/**
 * Third-party sources AI engines are likely to draw on for this brand. This is one model's
 * estimate (no mention counting or live engine queries happen), so results carry
 * `estimated: true`. Without an AI key the route returns 503 instead of sample data.
 */

interface CitationSource {
  id: string;
  domain: string;
  name: string;
  type: string;
  authorityScore: number | null;
  brandMentions: number | null;
  competitorMentions: number | null;
  citedByModels: string[];
  status: 'Strong Presence' | 'Citation Gap' | 'Action Needed';
  impactLevel: 'Critical' | 'High' | 'Moderate';
  recommendedAction: string;
}

const notConfigured = () =>
  NextResponse.json({ success: false, error: 'AI analysis is not configured yet', notConfigured: true }, { status: 503 });
const aiFailed = () => NextResponse.json({ success: false, error: 'AI analysis failed. Please try again.' }, { status: 502 });

const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const numOrNull = (v: unknown, max = 100000) => {
  const n = Number(v);
  return v !== null && v !== '' && Number.isFinite(n) ? Math.max(0, Math.min(max, Math.round(n))) : null;
};
const oneOf = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
  (allowed as readonly string[]).includes(v as string) ? (v as T) : fallback;

export async function GET(req: NextRequest) {
  try {
    const g = await requirePaidUser();
    if (g.response) return g.response;
    const limited = rateLimit(`aeo-citations:${g.user.email}`, 20, 60_000);
    if (limited) return limited;

    const { searchParams } = new URL(req.url);
    const cleanDomain = normalizeDomain(searchParams.get('domain'));
    const notOwn = assertOwnDomain(g.user, cleanDomain);
    if (notOwn) return notOwn;
    if (!cleanDomain) return badRequest('A valid domain is required');
    const cleanBrand = str(searchParams.get('brand'), 120);
    if (!cleanBrand) return badRequest('Brand name is required');
    const industry = str(searchParams.get('industry'), 160);

    const token = process.env.AWS_BEARER_TOKEN_BEDROCK || process.env.VITE_BEDROCK_API_KEY;
    if (!token) return notConfigured();
    process.env.AWS_BEARER_TOKEN_BEDROCK = token;
    const client = new BedrockRuntimeClient({ region: 'us-east-1' });

    const prompt = `You are an Answer Engine Optimization analyst. You cannot browse the web.
Using only your own knowledge, estimate up to 6 third-party platforms that AI assistants are most likely to draw on when answering questions about:
Brand: ${JSON.stringify(cleanBrand)}
Domain: ${JSON.stringify(cleanDomain)}
Industry: ${JSON.stringify(industry || 'not specified')}

Honesty rules:
- If you don't know the brand's presence on a platform, use null for numbers and status "Action Needed".
- brandMentions / competitorMentions are rough estimates or null. Never invent precise counts you have no basis for.
- Do not claim the brand has reviews or profiles you are not aware of.

Return ONLY a JSON array:
[
  {
    "id": "slug",
    "domain": "example.com",
    "name": "Platform name",
    "type": "Review Platform" | "Community Forum" | "Encyclopedia" | "Industry Publication" | "Social Video",
    "authorityScore": <0-100 or null>,
    "brandMentions": <number or null>,
    "competitorMentions": <number or null>,
    "citedByModels": ["ChatGPT", "Perplexity", ...],
    "status": "Strong Presence" | "Citation Gap" | "Action Needed",
    "impactLevel": "Critical" | "High" | "Moderate",
    "recommendedAction": "Concrete action for this brand"
  }
]`;

    let raw: any[] | null = null;
    try {
      const res = await client.send(
        new ConverseCommand({
          modelId: 'us.anthropic.claude-haiku-4-5-20251001-v1:0',
          messages: [{ role: 'user', content: [{ text: prompt }] }],
          inferenceConfig: { maxTokens: 1500, temperature: 0.2 }
        })
      );
      const text = res.output?.message?.content?.[0]?.text?.trim() || '';
      const match = text.match(/\[[\s\S]*\]/);
      if (match) {
        const parsed = JSON.parse(match[0]);
        if (Array.isArray(parsed)) raw = parsed;
      }
    } catch (err) {
      console.warn('[AEO citations] Bedrock error', (err as Error).name);
    }
    if (!raw || raw.length === 0) return aiFailed();

    const sources: CitationSource[] = raw
      .filter((s) => s && typeof s === 'object')
      .slice(0, 8)
      .map((s, i) => ({
        id: str(s.id, 60) || `source-${i + 1}`,
        domain: str(s.domain, 120),
        name: str(s.name, 160) || str(s.domain, 120) || `Source ${i + 1}`,
        type: str(s.type, 60),
        authorityScore: numOrNull(s.authorityScore, 100),
        brandMentions: numOrNull(s.brandMentions),
        competitorMentions: numOrNull(s.competitorMentions),
        citedByModels: Array.isArray(s.citedByModels) ? s.citedByModels.filter((m: unknown) => typeof m === 'string').slice(0, 8) : [],
        status: oneOf(s.status, ['Strong Presence', 'Citation Gap', 'Action Needed'] as const, 'Action Needed'),
        impactLevel: oneOf(s.impactLevel, ['Critical', 'High', 'Moderate'] as const, 'Moderate'),
        recommendedAction: str(s.recommendedAction, 400)
      }));

    return NextResponse.json({
      success: true,
      estimated: true,
      method: 'ai-estimate',
      data: {
        domain: cleanDomain,
        brandName: cleanBrand,
        industry,
        sources,
        totalSourcesMonitored: sources.length,
        criticalGapsCount: sources.filter((s) => s.status === 'Citation Gap').length,
        strongPresenceCount: sources.filter((s) => s.status === 'Strong Presence').length,
        estimated: true,
        method: 'ai-estimate',
        lastAudited: new Date().toISOString()
      }
    });
  } catch (err) {
    return errorResponse(err);
  }
}
