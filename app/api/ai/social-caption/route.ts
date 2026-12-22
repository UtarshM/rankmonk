import { NextResponse } from 'next/server';
import { requirePaidUser, readJson, badRequest, rateLimit, errorResponse } from '@/lib/guards';
import { converseJson, TEXT_MODELS } from '@/lib/bedrock';
import { assertOwnDomain } from '@/lib/accountRules';

/** Writes a social post caption in the customer's brand voice with Claude on AWS Bedrock. */

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const PLATFORM_RULES: Record<string, string> = {
  instagram: 'Instagram: hook in the first line, short lines, 3-6 emojis max, 5-8 relevant hashtags, under 1,200 characters.',
  facebook: 'Facebook: conversational, 1-3 short paragraphs, 0-3 hashtags, under 800 characters.',
  linkedin: 'LinkedIn: professional and specific, short paragraphs, no more than 2 emojis, 3-5 hashtags, under 1,300 characters.',
  twitter: 'X (Twitter): one punchy post under 270 characters including 1-2 hashtags.'
};

export async function POST(req: Request) {
  try {
    const guard = await requirePaidUser();
    if (guard.response) return guard.response;
    const limited = rateLimit(`caption:${guard.user.email}`, 20, 60_000);
    if (limited) return limited;

    const body = await readJson(req);
    if (!body) return badRequest('Invalid request');
    const domainCheck = assertOwnDomain(guard.user, body.domain);
    if (domainCheck) return domainCheck;

    const platform = PLATFORM_RULES[str(body.platform, 20)] ? str(body.platform, 20) : 'instagram';
    const brandName = str(body.brandName, 80) || guard.user.domain || 'our brand';
    const industry = str(body.industry, 160);
    const description = str(body.description, 600);
    const topic = str(body.topic, 400);
    const voice = Array.isArray(body.voiceTags) ? body.voiceTags.map((t: unknown) => str(t, 30)).filter(Boolean).slice(0, 8) : [];

    const prompt = `Write one social media post for the brand below.

Brand: ${JSON.stringify(brandName)}
Website: ${JSON.stringify(guard.user.domain || str(body.domain, 120))}
Industry: ${JSON.stringify(industry || 'not specified')}
What the brand does: ${JSON.stringify(description || 'not specified')}
Brand voice: ${JSON.stringify(voice.join(', ') || 'clear, friendly, professional')}
Post topic or draft from the user: ${JSON.stringify(topic || 'pick a useful, timely topic about what the brand does')}
Platform rules: ${PLATFORM_RULES[platform]}

Rules:
- Write about this brand's real product or service only. Do not mention SEO, AEO or Rank Monk unless that is what the brand sells.
- Do not invent statistics, prices, awards, customer names or discounts.
- End with a natural call to action.

Return ONLY JSON: {"caption": "<post text without the hashtags>", "hashtags": ["#Tag", "#Tag"]}`;

    const result = await converseJson<{ caption?: string; hashtags?: string[] }>(prompt, {
      models: [TEXT_MODELS.haiku, TEXT_MODELS.sonnet, TEXT_MODELS.novaPro],
      maxTokens: 900,
      temperature: 0.8
    });
    const caption = str(result?.data?.caption, 2200);
    if (!caption) {
      return NextResponse.json({ success: false, error: 'The AI writer is unavailable right now. Please try again in a minute.' }, { status: 503 });
    }
    const hashtags = (Array.isArray(result?.data?.hashtags) ? result!.data.hashtags : [])
      .map((h) => str(h, 40).replace(/\s+/g, ''))
      .filter(Boolean)
      .map((h) => (h.startsWith('#') ? h : `#${h}`))
      .slice(0, 10);

    return NextResponse.json({ success: true, caption, hashtags, platform });
  } catch (err) {
    return errorResponse(err);
  }
}
