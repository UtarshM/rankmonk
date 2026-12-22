import { assertOwnDomain } from '@/lib/accountRules';
import { NextRequest, NextResponse } from 'next/server';
import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';
import { requirePaidUser, readJson, badRequest, errorResponse, rateLimit, normalizeDomain } from '@/lib/guards';

/**
 * Drafts brand-specific answer content (HTML block + FAQ JSON-LD) for one buyer prompt.
 * Content is AI-written from what the user supplied; it is a draft that the user must
 * review before deploying. Every interpolated value is HTML-escaped.
 */

const notConfigured = () =>
  NextResponse.json({ success: false, error: 'AI analysis is not configured yet', notConfigured: true }, { status: 503 });
const aiFailed = () => NextResponse.json({ success: false, error: 'AI content generation failed. Please try again.' }, { status: 502 });

const str = (v: unknown, max = 300) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** JSON safe to embed inside <script type="application/ld+json">. */
const safeJson = (v: unknown) =>
  JSON.stringify(v, null, 2).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');

export async function POST(req: NextRequest) {
  try {
    const g = await requirePaidUser();
    if (g.response) return g.response;
    const limited = rateLimit(`aeo-remediate:${g.user.email}`, 20, 60_000);
    if (limited) return limited;

    const body = await readJson(req);
    if (!body) return badRequest('Invalid request body');

    const cleanPrompt = str(body.prompt, 300).replace(/^["']|["']$/g, '');
    const cleanDomain = normalizeDomain(body.domain);
    const notOwn = assertOwnDomain(g.user, cleanDomain);
    if (notOwn) return notOwn;
    const brandName = str(body.brandName, 120);
    const industry = str(body.industry, 160);
    const targetMarket = str(body.targetMarket, 120);
    const summary = str(body.summary, 800);
    const incumbent = str(body.incumbentWinner, 120);

    if (!cleanPrompt) return badRequest('Prompt is required');
    if (!cleanDomain) return badRequest('A valid domain is required');
    if (!brandName) return badRequest('Brand name is required');

    const token = process.env.AWS_BEARER_TOKEN_BEDROCK || process.env.VITE_BEDROCK_API_KEY;
    if (!token) return notConfigured();
    process.env.AWS_BEARER_TOKEN_BEDROCK = token;
    const client = new BedrockRuntimeClient({ region: 'us-east-1' });

    const aiPrompt = `Write a short, factual answer block a website could publish so AI assistants can answer a buyer's question accurately.
Buyer question: ${JSON.stringify(cleanPrompt)}
Brand: ${JSON.stringify(brandName)}
Website: https://${cleanDomain}
Industry: ${JSON.stringify(industry || 'not specified')}
Market: ${JSON.stringify(targetMarket || 'not specified')}
Owner-provided description: ${JSON.stringify(summary || 'none')}

Rules:
- Describe only what the brand plausibly does based on the information above. If unsure, stay general.
- Do NOT invent statistics, prices, awards, certifications, customer names, integrations or guarantees.
- Do not disparage competitors.
- Plain text only (no HTML or markdown).

Return ONLY a JSON object:
{
  "headline": "short heading answering the question",
  "paragraph": "2-3 sentence answer",
  "bullets": ["key point", "key point", "key point"],
  "faqAnswer": "1-2 sentence direct answer for FAQ schema",
  "strategy": "2-3 sentences on why this content may help the brand be cited for this question${incumbent ? ` (AI estimate currently favours ${JSON.stringify(incumbent)})` : ''}"
}`;

    let parsed: any = null;
    for (const modelId of ['us.anthropic.claude-haiku-4-5-20251001-v1:0', 'us.anthropic.claude-sonnet-4-6']) {
      try {
        const res = await client.send(
          new ConverseCommand({
            modelId,
            messages: [{ role: 'user', content: [{ text: aiPrompt }] }],
            inferenceConfig: { maxTokens: 1000, temperature: 0.3 }
          })
        );
        const text = res.output?.message?.content?.[0]?.text?.trim() || '';
        const match = text.match(/\{[\s\S]*\}/);
        if (match) {
          parsed = JSON.parse(match[0]);
          break;
        }
      } catch (e) {
        console.warn('[remediate-prompt] model failed', modelId, (e as Error).name);
      }
    }
    const headline = str(parsed?.headline, 200);
    const paragraph = str(parsed?.paragraph, 1200);
    const faqAnswer = str(parsed?.faqAnswer, 600) || paragraph;
    if (!headline || !paragraph) return aiFailed();
    const bullets: string[] = Array.isArray(parsed.bullets)
      ? parsed.bullets.map((b: unknown) => str(b, 300)).filter(Boolean).slice(0, 5)
      : [];

    const groundingSnippet = [
      `<section class="aeo-answer-block" data-entity="${escapeHtml(brandName)}">`,
      `  <h2>${escapeHtml(headline)}</h2>`,
      `  <p>${escapeHtml(paragraph)}</p>`,
      ...(bullets.length ? ['  <ul>', ...bullets.map((b) => `    <li>${escapeHtml(b)}</li>`), '  </ul>'] : []),
      `</section>`
    ].join('\n');

    const schemaJsonLd = safeJson({
      '@context': 'https://schema.org',
      '@graph': [
        { '@type': 'Organization', '@id': `https://${cleanDomain}/#organization`, name: brandName, url: `https://${cleanDomain}` },
        {
          '@type': 'FAQPage',
          mainEntity: [{ '@type': 'Question', name: cleanPrompt, acceptedAnswer: { '@type': 'Answer', text: faqAnswer } }]
        }
      ]
    });

    return NextResponse.json({
      success: true,
      estimated: true,
      method: 'ai-generated',
      reviewRequired: true,
      prompt: cleanPrompt,
      brandName,
      domain: cleanDomain,
      incumbentWinner: incumbent,
      groundingSnippet,
      schemaJsonLd,
      displacementStrategy: str(parsed.strategy, 800),
      generatedAt: new Date().toISOString()
    });
  } catch (err) {
    return errorResponse(err);
  }
}
