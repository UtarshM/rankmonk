import { assertOwnDomain } from '@/lib/accountRules';
import { reserveUsage } from '@/lib/usage';
import { NextRequest, NextResponse } from 'next/server';
import { generateArticle } from '@/lib/blogEngine';
import { badRequest, errorResponse, rateLimit, readJson, requirePaidUser } from '@/lib/guards';

const SMALL_WORDS = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'in', 'nor', 'of', 'on', 'or', 'per', 'the', 'to', 'vs', 'via', 'with']);

/** Title Case a keyword, keeping small words lowercase except the first word. Existing capitals (e.g. "SEO") are kept. */
function toTitleCase(text: string): string {
  return text
    .split(/(\s+)/)
    .map((word, i) => {
      if (/^\s+$/.test(word) || !word) return word;
      const lower = word.toLowerCase();
      if (i > 0 && SMALL_WORDS.has(lower)) return lower;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join('');
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Long AI generations (with a retry) need more than the default time.
export const maxDuration = 120;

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

    const notOwn = assertOwnDomain(guard.user, brandDomain);
    if (notOwn) return notOwn;

    const requestedWords = Math.min(3000, Math.max(300, Number(wordCountTarget) || 1500));
    const generate = (target: number) => generateArticle({
      keyword: keyword.trim(),
      tone: tone || 'Professional & Authoritative',
      articleType: articleType === 'humanized-aeo' ? 'humanized-aeo' : 'humanized-seo',
      targetCountry: targetCountry || 'Global',
      wordCountTarget: target,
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

    const quota = await reserveUsage(guard.user, 'articles');
    if (quota.response) return quota.response;

    // Models reliably undershoot an "~N words" target, so ask for ~25% more than requested.
    let article;
    try {
      article = await generate(Math.round(requestedWords * 1.25));
    } catch (e) {
      await quota.release();
      throw e;
    }
    // If an AI-written draft still lands under 90% of the request, retry once with a
    // larger target and keep the longer draft (at most one extra generation).
    if (article.articleType && article.wordCount < requestedWords * 0.9) {
      const retry = await generate(Math.round(requestedWords * 1.5));
      if (retry.articleType && retry.wordCount > article.wordCount) article = retry;
    }

    // Only AI-written articles count against the plan; the offline draft is free.
    if (!article.articleType) await quota.release();

    // Title Case the keyword wherever it appears verbatim in the title / H1.
    const rawKeyword = keyword.trim();
    const titledKeyword = toTitleCase(rawKeyword);
    if (titledKeyword !== rawKeyword) {
      const keywordRe = new RegExp(escapeRegExp(rawKeyword), 'gi');
      const fixTitle = (text: string) => text.replace(keywordRe, titledKeyword);
      article.title = fixTitle(article.title);
      article.contentMarkdown = article.contentMarkdown.replace(/^# .*$/m, (line) => fixTitle(line));
      article.contentHtml = article.contentHtml.replace(/<h1([^>]*)>([\s\S]*?)<\/h1>/i, (_m, attrs, inner) => `<h1${attrs}>${fixTitle(inner)}</h1>`);
    }

    return NextResponse.json({
      success: true,
      article
    });
  } catch (err: any) {
    console.error('[API blogs/generate error]:', err);
    return errorResponse(err, 'Failed to generate blog article');
  }
}

