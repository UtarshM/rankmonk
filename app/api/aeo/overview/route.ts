import { assertOwnDomain } from '@/lib/accountRules';
import { NextRequest, NextResponse } from 'next/server';
import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';
import { requirePaidUser, badRequest, errorResponse, rateLimit, normalizeDomain } from '@/lib/guards';

/**
 * AEO visibility overview. One Bedrock model estimates how visible the brand is to AI
 * answer engines; no engine is queried and there is no stored history, so results carry
 * `estimated: true` and `trendTimeline` is empty until real snapshots exist.
 */

const notConfigured = () =>
  NextResponse.json({ success: false, error: 'AI analysis is not configured yet', notConfigured: true }, { status: 503 });
const aiFailed = () => NextResponse.json({ success: false, error: 'AI analysis failed. Please try again.' }, { status: 502 });

const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const score = (v: unknown) => {
  const n = Number(v);
  return v !== null && v !== '' && Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : null;
};
const count = (v: unknown) => {
  const n = Number(v);
  return v !== null && v !== '' && Number.isFinite(n) ? Math.max(0, Math.round(n)) : null;
};

// Display metadata only (names and colours); no scores.
const ENGINES = [
  { id: 'gemini', name: 'Google Gemini', company: 'Google', color: '#1a73e8', accent: 'bg-blue-50 text-blue-800 border-blue-200' },
  { id: 'chatgpt', name: 'ChatGPT', company: 'OpenAI', color: '#10a37f', accent: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  { id: 'perplexity', name: 'Perplexity', company: 'Perplexity', color: '#6366f1', accent: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
  { id: 'claude', name: 'Claude', company: 'Anthropic', color: '#d97706', accent: 'bg-amber-50 text-amber-800 border-amber-200' }
];

export async function GET(req: NextRequest) {
  try {
    const g = await requirePaidUser();
    if (g.response) return g.response;
    const limited = rateLimit(`aeo-overview:${g.user.email}`, 20, 60_000);
    if (limited) return limited;

    const { searchParams } = new URL(req.url);
    const cleanDomain = normalizeDomain(searchParams.get('domain'));
    const notOwn = assertOwnDomain(g.user, cleanDomain);
    if (notOwn) return notOwn;
    if (!cleanDomain) return badRequest('A valid domain is required');
    const cleanBrand = str(searchParams.get('brand'), 120);
    if (!cleanBrand) return badRequest('Brand name is required');
    const industry = str(searchParams.get('industry'), 160);
    const targetMarket = str(searchParams.get('market'), 120);

    const token = process.env.AWS_BEARER_TOKEN_BEDROCK || process.env.VITE_BEDROCK_API_KEY;
    if (!token) return notConfigured();
    process.env.AWS_BEARER_TOKEN_BEDROCK = token;
    const client = new BedrockRuntimeClient({ region: 'us-east-1' });

    const prompt = `You are an Answer Engine Optimization analyst. You cannot browse the web and you are not querying any AI product.
From your own knowledge, ESTIMATE how visible this brand is in AI assistant answers:
- Brand: ${JSON.stringify(cleanBrand)}
- Domain: ${JSON.stringify(cleanDomain)}
- Industry: ${JSON.stringify(industry || 'not specified')}
- Target market: ${JSON.stringify(targetMarket || 'not specified')}

Honesty rules:
- Do not inflate. If you don't recognise the brand, scores should be low and "citationRank" should say so.
- Use null for anything you have no basis to estimate.
- "entityVerification.status" is "Consistent" only if your knowledge matches the given value, "Unknown" if you don't know, "Inconsistent" if it conflicts.

Return ONLY a JSON object:
{
  "overallAeoScore": <0-100>,
  "geoReadinessIndex": <0-100 or null>,
  "shareOfVoice": <0-100 or null>,
  "citationRank": "<short honest label>",
  "sentimentDistribution": { "positive": <0-100 or null>, "neutral": <0-100 or null>, "negative": <0-100 or null>, "hallucinationRisk": "Low" | "Moderate" | "High" | "Unknown", "entityClarity": <0-100 or null> },
  "models": [
    { "id": "gemini", "score": <0-100>, "position": "<short label>", "sentiment": "positive" | "neutral" | "negative" | "unknown" },
    { "id": "chatgpt", ... }, { "id": "perplexity", ... }, { "id": "claude", ... }
  ],
  "entityVerification": [
    { "attribute": "Primary Product Category", "groundedValue": ${JSON.stringify(industry || 'unknown')}, "status": "...", "note": "<why>" },
    { "attribute": "Geographic Market Focus", "groundedValue": ${JSON.stringify(targetMarket || 'unknown')}, "status": "...", "note": "<why>" },
    { "attribute": "Official Website", "groundedValue": "https://${cleanDomain}", "status": "...", "note": "<why>" }
  ]
}`;

    const candidateModels = [
      'us.anthropic.claude-haiku-4-5-20251001-v1:0',
      'us.anthropic.claude-sonnet-4-6',
      'us.amazon.nova-pro-v1:0'
    ];

    let aiData: any = null;
    for (const modelId of candidateModels) {
      try {
        const res = await client.send(
          new ConverseCommand({
            modelId,
            messages: [{ role: 'user', content: [{ text: prompt }] }],
            inferenceConfig: { maxTokens: 2000, temperature: 0.2 }
          })
        );
        const text = res.output?.message?.content?.[0]?.text?.trim() || '';
        const match = text.match(/\{[\s\S]*\}/);
        if (match) {
          aiData = JSON.parse(match[0]);
          break;
        }
      } catch (mErr) {
        console.warn('[AEO overview] model failed', modelId, (mErr as Error).name);
      }
    }
    if (!aiData || typeof aiData !== 'object') return aiFailed();

    const rawModels: any[] = Array.isArray(aiData.models) ? aiData.models : [];
    const models = ENGINES.map((e) => {
      const m = rawModels.find((x) => x && x.id === e.id) || {};
      return {
        ...e,
        score: score(m.score),
        position: str(m.position, 120) || 'Unknown',
        sentiment: str(m.sentiment, 20) || 'unknown',
        estimated: true
      };
    });

    const sd = aiData.sentimentDistribution || {};
    const sentimentDistribution = {
      positive: score(sd.positive),
      neutral: score(sd.neutral),
      negative: score(sd.negative),
      hallucinationRisk: ['Low', 'Moderate', 'High'].includes(sd.hallucinationRisk) ? sd.hallucinationRisk : 'Unknown',
      entityClarity: score(sd.entityClarity)
    };

    const entityVerification = (Array.isArray(aiData.entityVerification) ? aiData.entityVerification : [])
      .filter((e: any) => e && typeof e === 'object')
      .slice(0, 6)
      .map((e: any) => ({
        attribute: str(e.attribute, 80),
        groundedValue: str(e.groundedValue, 200),
        status: ['Consistent', 'Inconsistent', 'Unknown'].includes(e.status) ? e.status : 'Unknown',
        note: str(e.note, 300)
      }));

    return NextResponse.json({
      success: true,
      estimated: true,
      method: 'ai-estimate',
      data: {
        domain: cleanDomain,
        brandName: cleanBrand,
        industry,
        targetMarket,
        overallAeoScore: score(aiData.overallAeoScore),
        geoReadinessIndex: score(aiData.geoReadinessIndex),
        shareOfVoice: score(aiData.shareOfVoice),
        totalCitations: count(aiData.totalCitations),
        citationRank: str(aiData.citationRank, 160),
        sentimentDistribution,
        models,
        // No historical snapshots are stored yet, so there is no real trend to show.
        trendTimeline: [],
        entityVerification,
        estimated: true,
        method: 'ai-estimate',
        lastUpdated: new Date().toISOString()
      }
    });
  } catch (err) {
    return errorResponse(err);
  }
}
