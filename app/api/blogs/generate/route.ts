import { NextRequest, NextResponse } from 'next/server';
import { generateArticle } from '@/lib/blogEngine';
import { badRequest, errorResponse, rateLimit, readJson, requirePaidUser } from '@/lib/guards';

export async function POST(req: NextRequest) {
  try {
    const guard = await requirePaidUser();
    if (guard.response) return guard.response;
    const limited = rateLimit(`blog:${guard.user.email}`, 6, 60_000);
    if (limited) return limited;

    const body = await readJson(req);
    if (!body) return badRequest('Invalid request');
    const {
      keyword,
      tone,
      articleType,
      targetCountry,
      wordCountTarget,
      includeFaq,
      includeToc,
      brandName,
      brandDomain,
      industry,
      businessCategory,
      targetAudience,
      brandPositioning,
      brandSummary,
      crawledPages,
      competitors
    } = body;

    if (!keyword || typeof keyword !== 'string' || !keyword.trim()) {
      return NextResponse.json(
        { success: false, error: 'Target keyword or topic is required' },
        { status: 400 }
      );
    }

    const article = await generateArticle({
      keyword: keyword.trim(),
      tone: tone || 'Professional & Authoritative',
      articleType: articleType === 'humanized-aeo' ? 'humanized-aeo' : 'humanized-seo',
      targetCountry: targetCountry || 'Global',
      wordCountTarget: Number(wordCountTarget) || 1500,
      includeFaq: includeFaq !== false,
      includeToc: includeToc !== false,
      brandName: brandName || 'Rank Monk',
      brandDomain: brandDomain || '',
      industry: industry || '',
      businessCategory: businessCategory || '',
      targetAudience: targetAudience || '',
      brandPositioning: brandPositioning || '',
      brandSummary: brandSummary || '',
      crawledPages: Array.isArray(crawledPages) ? crawledPages : [],
      competitors: competitors || []
    });

    return NextResponse.json({
      success: true,
      article
    });
  } catch (err: any) {
    console.error('[API blogs/generate error]:', err);
    return errorResponse(err, 'Failed to generate blog article');
  }
}

