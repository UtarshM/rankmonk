import { assertOwnDomain } from '@/lib/accountRules';
import { NextRequest, NextResponse } from 'next/server';
import { requirePaidUser, readJson, badRequest, errorResponse, rateLimit, normalizeDomain } from '@/lib/guards';

// These are rule-based template suggestions (no AI). Rationales report real, computed lengths.
const MAX_FIXES = 200;
const escAttr = (v: string) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const firstNumber = (v: unknown) => {
  const m = String(v ?? '').match(/(\d+)/);
  return m ? parseInt(m[1], 10) : null;
};
const lengthNote = (n: number, min: number, max: number) =>
  n < min ? `below the recommended ${min}-${max}` : n > max ? `above the recommended ${min}-${max}` : `within the recommended ${min}-${max}`;

function createFixesForIssue(
  issueId: string,
  failedPages: any[],
  cleanDomain: string,
  brandName: string,
  industry: string
) {
  const normId = (issueId || '').toLowerCase();

  return failedPages.map((page: any, idx: number) => {
    const urlStr = page.url || '';
    let pathname = '/';
    try {
      pathname = new URL(urlStr, `https://${cleanDomain}`).pathname;
    } catch (e) {
      pathname = urlStr.replace(`https://${cleanDomain}`, '') || '/';
    }
    pathname = pathname.replace(/\/$/, '') || '/';

    const pathSegments = pathname.split('/').filter(Boolean);
    const leafName = pathSegments.length > 0
      ? pathSegments[pathSegments.length - 1].replace(/[-_]/g, ' ')
      : 'Home';
    const capitalizedLeaf = leafName.charAt(0).toUpperCase() + leafName.slice(1);

    let fixType = 'meta_description';
    let originalValue = page.detail || 'Missing / Not Set';
    let proposedValue = '';
    let codeSnippet = '';
    let rationale = '';

    // 1. Broken 404 / 5xx Pages -> 301 Permanent Redirect
    if (normId.includes('broken') || normId.includes('404') || normId.includes('http') || normId.includes('status')) {
      fixType = 'redirect_301';
      originalValue = page.detail || 'HTTP 404 Not Found (Broken Page)';
      
      // Determine smart fallback destination based on pathname keywords
      let destination = '/';
      const lowerPath = pathname.toLowerCase();
      if (lowerPath.includes('mailto') || lowerPath.includes('career') || lowerPath.includes('job') || lowerPath.includes('hiring')) {
        destination = '/careers';
      } else if (lowerPath.includes('ticket') || lowerPath.includes('tenant') || lowerPath.includes('portal') || lowerPath.includes('client')) {
        destination = '/support';
      } else if (lowerPath.includes('lease') || lowerPath.includes('prop') || lowerPath.includes('service') || lowerPath.includes('product')) {
        destination = '/services';
      } else if (lowerPath.includes('price') || lowerPath.includes('plan') || lowerPath.includes('cost')) {
        destination = '/pricing';
      } else if (lowerPath.includes('contact') || lowerPath.includes('support') || lowerPath.includes('help')) {
        destination = '/contact';
      } else if (lowerPath.includes('about') || lowerPath.includes('team')) {
        destination = '/about';
      } else {
        destination = '/';
      }

      proposedValue = `301 Permanent Redirect: ${pathname} ➔ ${destination}`;
      codeSnippet = JSON.stringify({
        source: pathname,
        destination: destination,
        permanent: true
      }, null, 2);
      
      if (lowerPath.includes('mailto')) {
        rationale = `Detected broken mailto link ("${pathname}") returning 404 crawl errors. Permanent 301 redirect safely navigates users & crawlers to "${destination}".`;
      } else {
        rationale = `Permanent 301 redirect captures link equity from broken route "${pathname}", preserves crawl budget, and navigates visitors to active "${destination}".`;
      }
    }
    // 2. Robots Noindex Blocking
    else if (normId.includes('noindex')) {
      fixType = 'robots_directive';
      originalValue = page.detail || 'Robots meta tag blocking indexing';
      proposedValue = '<meta name="robots" content="index, follow" />';
      codeSnippet = `<meta name="robots" content="index, follow" />`;
      rationale = 'Replaces restrictive noindex directive to instruct search engine and AI crawlers to index this page.';
    }
    // 3. Missing Meta Description
    else if (normId.includes('missing-meta') || normId.includes('meta-desc') && normId.includes('missing')) {
      fixType = 'meta_description';
      originalValue = 'Missing (<meta name="description"> tag absent)';
      if (pathname === '/') {
        proposedValue = `${brandName}: ${industry}. Learn what we offer, how it works and how to get started.`;
      } else {
        proposedValue = `${capitalizedLeaf} by ${brandName}. Learn more about ${capitalizedLeaf.toLowerCase()}, how it works and how to get started.`;
      }
      codeSnippet = `<meta name="description" content="${escAttr(proposedValue)}" />`;
      rationale = `Template suggestion: ${proposedValue.length} characters (${lengthNote(proposedValue.length, 120, 160)}). Edit it to describe this page accurately before publishing.`;
    }
    // 4. Meta Description Too Long
    else if (normId.includes('meta-desc-too-long') || normId.includes('meta') && normId.includes('long')) {
      fixType = 'meta_description';
      originalValue = page.detail || 'Exceeds 160 characters';
      proposedValue = `${capitalizedLeaf} by ${brandName}: an overview of ${capitalizedLeaf.toLowerCase()} and how to get started.`;
      codeSnippet = `<meta name="description" content="${escAttr(proposedValue)}" />`;
      {
        const before = firstNumber(page.detail);
        rationale = `${before ? `Current description is ${before} characters; ` : ''}suggested replacement is ${proposedValue.length} characters (${lengthNote(proposedValue.length, 120, 160)}). Template-based: edit to match the page before publishing.`;
      }
    }
    // 5. Title Tag Too Long
    else if (normId.includes('title-too-long') || normId.includes('title') && normId.includes('long')) {
      fixType = 'title';
      originalValue = page.detail || 'Exceeds 65 characters';
      proposedValue = `${capitalizedLeaf} Solutions | ${brandName}`;
      codeSnippet = `<title>${escAttr(proposedValue)}</title>`;
      {
        const before = firstNumber(page.detail);
        rationale = `${before ? `Current title is ${before} characters; ` : ''}suggested title is ${proposedValue.length} characters (${lengthNote(proposedValue.length, 30, 65)}). Template-based: edit before publishing.`;
      }
    }
    // 6. Title Tag Too Short
    else if (normId.includes('title-too-short') || normId.includes('title') && normId.includes('short')) {
      fixType = 'title';
      originalValue = page.detail || 'Under 30 characters';
      proposedValue = `${capitalizedLeaf} — Modern Platform & Solutions | ${brandName}`;
      codeSnippet = `<title>${escAttr(proposedValue)}</title>`;
      {
        const before = firstNumber(page.detail);
        rationale = `${before ? `Current title is ${before} characters; ` : ''}suggested title is ${proposedValue.length} characters (${lengthNote(proposedValue.length, 30, 65)}). Template-based: edit before publishing.`;
      }
    }
    // 7. Duplicate Titles
    else if (normId.includes('duplicate-title') || normId.includes('duplicate')) {
      fixType = 'title';
      originalValue = page.detail || 'Duplicate title shared across multiple pages';
      proposedValue = `${capitalizedLeaf} — ${brandName} Official`;
      codeSnippet = `<title>${escAttr(proposedValue)}</title>`;
      rationale = `Distinct per-page title (${proposedValue.length} characters) derived from the URL path, to avoid duplicate titles. Template-based: edit before publishing.`;
    }
    // 8. Missing Image Alt Text
    else if (normId.includes('alt')) {
      fixType = 'alt_text';
      originalValue = page.detail || 'Missing alt attribute';
      proposedValue = `${brandName} ${capitalizedLeaf} - Architecture and workflow interface overview`;
      codeSnippet = `alt="${escAttr(proposedValue)}"`;
      rationale = 'Descriptive accessibility tag providing context for search engine image crawlers and screen readers.';
    }
    // 9. Canonicalised Away
    else if (normId.includes('canonical')) {
      fixType = 'canonical';
      originalValue = page.detail || 'Canonical points to external URL';
      proposedValue = `https://${cleanDomain}${pathname}`;
      codeSnippet = `<link rel="canonical" href="${proposedValue}" />`;
      rationale = 'Self-referential canonical tag ensuring search engines recognize this unique route as the authoritative indexable page.';
    }
    // 10. Missing H1 or Multiple H1
    else if (normId.includes('h1')) {
      fixType = 'heading_h1';
      originalValue = page.detail || 'Missing or multiple H1 tags';
      const lowerPath = pathname.toLowerCase();
      if (pathname === '/') {
        proposedValue = `${brandName} — Official Platform & Solutions`;
      } else if (lowerPath.includes('vendor')) {
        proposedValue = `${brandName} Vendor Management & Verified Services`;
      } else if (lowerPath.includes('pricing') || lowerPath.includes('plan')) {
        proposedValue = `${brandName} Enterprise Pricing & Flexible Plans`;
      } else if (lowerPath.includes('about')) {
        proposedValue = `About ${brandName} — Platform Architecture & Mission`;
      } else if (lowerPath.includes('contact')) {
        proposedValue = `Contact ${brandName} Support & Inquiries`;
      } else if (lowerPath.includes('ticket') || lowerPath.includes('tenant') || lowerPath.includes('support')) {
        proposedValue = `${brandName} Portal & Support Desk`;
      } else if (lowerPath.includes('lease') || lowerPath.includes('leasing')) {
        proposedValue = `${brandName} Commercial Leasing & Workspace Management`;
      } else {
        proposedValue = `${brandName} ${capitalizedLeaf}`;
      }
      codeSnippet = `<h1>${escAttr(proposedValue)}</h1>`;
      rationale = 'Provides clear semantic hierarchy and primary topical keyword anchor for crawler document structure.';
    }
    // 11. Missing Schema.org JSON-LD
    else if (normId.includes('schema')) {
      fixType = 'schema_jsonld';
      originalValue = 'No structured JSON-LD schema found';
      const schemaObj = {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: `${brandName} ${capitalizedLeaf}`,
        description: `${capitalizedLeaf} — ${brandName}`,
        url: `https://${cleanDomain}${pathname}`,
        publisher: {
          '@type': 'Organization',
          name: brandName,
          url: `https://${cleanDomain}`
        }
      };
      proposedValue = JSON.stringify(schemaObj, null, 2);
      codeSnippet = `<script type="application/ld+json">\n${proposedValue}\n</script>`;
      rationale = 'Injects Schema.org JSON-LD to power Google Rich Snippets and Answer Engine citations (ChatGPT, Perplexity, Gemini).';
    }
    // 12. Thin Content
    else if (normId.includes('thin')) {
      fixType = 'content_enrichment';
      originalValue = page.detail || 'Under 300 words';
      proposedValue = `Expanded FAQ and solution architecture module for ${capitalizedLeaf}`;
      codeSnippet = `<!-- Outline for expanding ${escAttr(capitalizedLeaf)}: write the copy yourself -->\n<section>\n  <h2>What is ${escAttr(capitalizedLeaf)}?</h2>\n  <h2>How it works</h2>\n  <h2>Frequently asked questions</h2>\n</section>`;
      rationale = `${page.detail ? `${page.detail}. ` : ''}This is an outline only; add original copy to bring the page above 300 words.`;
    }
    // Fallback
    else {
      fixType = 'meta_description';
      proposedValue = `${capitalizedLeaf} by ${brandName}. Learn more and get in touch.`;
      codeSnippet = `<meta name="description" content="${escAttr(proposedValue)}" />`;
      rationale = `Template suggestion: ${proposedValue.length} characters. Edit before publishing.`;
    }

    return {
      id: `fix_${normId.replace(/[^a-z0-9]/g, '_')}_${idx}_${Date.now()}`,
      issueId,
      url: urlStr,
      pathname,
      type: fixType,
      originalValue,
      proposedValue,
      codeSnippet,
      rationale
    };
  });
}

export async function POST(req: NextRequest) {
  try {
    const g = await requirePaidUser();
    if (g.response) return g.response;
    const limited = rateLimit(`generate-fixes:${g.user.email}`, 60, 60 * 60 * 1000);
    if (limited) return limited;

    const body = await readJson(req);
    if (!body) return badRequest('Invalid JSON body');
    const cleanDomain = normalizeDomain(body.domain);
    const notOwn = assertOwnDomain(g.user, cleanDomain);
    if (notOwn) return notOwn;
    if (!cleanDomain) return badRequest('Please provide a valid domain');
    const domainParts = cleanDomain.split('.')[0] || 'Brand';
    const autoBrand = domainParts.charAt(0).toUpperCase() + domainParts.slice(1);
    const brandName = typeof body.brandName === 'string' && body.brandName.trim() ? body.brandName.trim().slice(0, 80) : autoBrand;
    const industry = typeof body.industry === 'string' && body.industry.trim() ? body.industry.trim().slice(0, 80) : 'our services';
    const {
      issueId,
      failedPages = [],
      issues = []
    } = body;

    let allFixes: any[] = [];

    if (Array.isArray(issues) && issues.length > 0) {
      // Batch mode: multiple issues
      for (const item of issues) {
        if (item.id && Array.isArray(item.failedPages) && item.failedPages.length > 0) {
          const itemFixes = createFixesForIssue(String(item.id), item.failedPages.slice(0, MAX_FIXES), cleanDomain, brandName, industry);
          allFixes.push(...itemFixes);
        }
      }
    } else if (issueId) {
      // Single issue mode
      allFixes = createFixesForIssue(String(issueId), Array.isArray(failedPages) ? failedPages : [], cleanDomain, brandName, industry);
    }
    allFixes = allFixes.slice(0, MAX_FIXES);

    return NextResponse.json({
      success: true,
      domain: cleanDomain,
      brandName,
      issueId: issueId || 'batch-all',
      generatedBy: 'template',
      totalFixes: allFixes.length,
      fixes: allFixes
    });
  } catch (err) {
    return errorResponse(err, 'Failed to generate SEO fixes. Please try again.');
  }
}
