import { assertOwnDomain } from '@/lib/accountRules';
import { NextResponse } from 'next/server';
import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';
import { requirePaidUser, readJson, badRequest, errorResponse, rateLimit, normalizeDomain } from '@/lib/guards';

/**
 * AI citation estimate for one search prompt. A single Bedrock model estimates how answer
 * engines would likely respond; nothing here queries ChatGPT, Perplexity, Gemini or Claude
 * directly, so every result is labelled `estimated: true`.
 */

const notConfigured = () =>
  NextResponse.json({ success: false, error: 'AI analysis is not configured yet', notConfigured: true }, { status: 503 });
const aiFailed = () =>
  NextResponse.json({ success: false, error: 'AI analysis failed. Please try again.' }, { status: 502 });

const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const clampScore = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : null;
};

const MODELS = [
  ['us.anthropic.claude-haiku-4-5-20251001-v1:0', 'Anthropic Claude Haiku 4.5 (AWS Bedrock)'],
  ['us.anthropic.claude-sonnet-4-6', 'Anthropic Claude Sonnet 4.6 (AWS Bedrock)'],
  ['us.amazon.nova-pro-v1:0', 'Amazon Nova Pro (AWS Bedrock)']
] as const;

export async function POST(req: Request) {
  try {
    const g = await requirePaidUser();
    if (g.response) return g.response;
    const limited = rateLimit(`aeo-simulate:${g.user.email}`, 20, 60_000);
    if (limited) return limited;

    const body = await readJson(req);
    if (!body) return badRequest('Invalid request body');

    const query = str(body.query, 500);
    const domain = normalizeDomain(body.domain);
    const notOwn = assertOwnDomain(g.user, domain);
    if (notOwn) return notOwn;
    const brandName = str(body.brandName, 120);
    const industry = str(body.industry, 160);
    const targetMarket = str(body.targetMarket, 120);

    if (!query) return badRequest('Query is required');
    if (!domain) return badRequest('A valid domain is required');
    if (!brandName) return badRequest('Brand name is required');

    const token = process.env.AWS_BEARER_TOKEN_BEDROCK || process.env.VITE_BEDROCK_API_KEY;
    if (!token) return notConfigured();
    process.env.AWS_BEARER_TOKEN_BEDROCK = token;
    const client = new BedrockRuntimeClient({ region: 'us-east-1' });

    const prompt = `You are an Answer Engine Optimization analyst. You cannot browse the web and you are NOT querying other AI products.
Using only your own knowledge, ESTIMATE how AI answer engines (Google Gemini, ChatGPT, Claude, Perplexity) would likely answer this prompt, and whether the brand would be mentioned.

- User prompt: ${JSON.stringify(query)}
- Brand: ${JSON.stringify(brandName)}
- Domain: ${JSON.stringify(domain)}
- Industry: ${JSON.stringify(industry || 'not specified')}
- Target market: ${JSON.stringify(targetMarket || 'not specified')}

Honesty rules:
- If you do not recognise the brand or are unsure, set "cited": false, give a low score, and say so in "sourceGrounding".
- Do not invent statistics, reviews, certifications or prices.
- Scores are your 0-100 estimate of how likely the brand is to be mentioned.

Return ONLY a JSON object, no markdown:
{
  "overallAeoScore": <0-100>,
  "citationStatus": "<short honest summary, e.g. 'Unlikely to be cited' or 'Likely mentioned alongside competitors'>",
  "models": {
    "gemini":     { "cited": <boolean>, "position": "<e.g. 'Not mentioned' or 'Likely listed among options'>", "visibilityScore": <0-100>, "citation": "<plausible short answer excerpt>", "sourceGrounding": "<why you think so>" },
    "chatgpt":    { ...same fields },
    "claude":     { ...same fields },
    "perplexity": { ...same fields }
  },
  "recommendations": ["<specific action for ${domain}>", "<action>", "<action>"]
}`;

    let parsed: any = null;
    let engine = '';
    for (const [modelId, label] of MODELS) {
      try {
        const res = await client.send(
          new ConverseCommand({
            modelId,
            messages: [{ role: 'user', content: [{ text: prompt }] }],
            inferenceConfig: { maxTokens: 1800, temperature: 0.2 }
          })
        );
        const text = res.output?.message?.content?.[0]?.text || '';
        const match = text.match(/\{[\s\S]*\}/);
        if (!match) continue;
        parsed = JSON.parse(match[0]);
        engine = label;
        break;
      } catch (e) {
        console.warn('[aeo-simulate] model failed', modelId, (e as Error).name);
      }
    }
    if (!parsed || typeof parsed !== 'object') return aiFailed();

    const models: Record<string, any> = {};
    for (const key of ['gemini', 'chatgpt', 'claude', 'perplexity']) {
      const m = parsed.models?.[key];
      if (!m || typeof m !== 'object') continue;
      models[key] = {
        cited: m.cited === true,
        position: str(m.position, 120),
        visibilityScore: clampScore(m.visibilityScore),
        citation: str(m.citation, 1200),
        sourceGrounding: str(m.sourceGrounding, 400)
      };
    }

    return NextResponse.json({
      success: true,
      estimated: true,
      method: 'ai-estimate',
      engine,
      data: {
        query,
        overallAeoScore: clampScore(parsed.overallAeoScore),
        citationStatus: str(parsed.citationStatus, 160),
        models,
        recommendations: Array.isArray(parsed.recommendations)
          ? parsed.recommendations.filter((r: unknown) => typeof r === 'string').slice(0, 6)
          : [],
        estimated: true,
        method: 'ai-estimate',
        engine
      }
    });
  } catch (err) {
    return errorResponse(err);
  }
}
