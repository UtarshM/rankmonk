import { assertOwnDomain } from '@/lib/accountRules';
import { NextRequest, NextResponse } from 'next/server';
import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';
import { requirePaidUser, readJson, badRequest, errorResponse, rateLimit, normalizeDomain } from '@/lib/guards';

/**
 * Batch prompt audit. One Bedrock model proposes buyer prompts and estimates whether the
 * brand is likely to be cited for each; no answer engine is queried. Results are returned
 * as-is (never padded with synthetic prompts) and carry `estimated: true`.
 */

export interface AuditedQueryItem {
  id: string;
  query: string;
  category: 'Best for' | 'Pricing' | 'Comparison' | 'How-to' | 'Alternatives' | 'System Integrations';
  cluster: string;
  intentRationale: string;
  estVolume: string;
  status: 'Cited #1' | 'Position #2' | 'Position #3' | 'Citation Gap';
  gemini: { cited: boolean; position: string };
  chatgpt: { cited: boolean; position: string };
  perplexity: { cited: boolean; position: string };
  claude: { cited: boolean; position: string };
  topCompetitorCited: string;
  modelSnippet: string;
  gapReason?: string;
}

export interface BatchAuditResult {
  promptCount: number;
  requestedPromptCount: number;
  overallAeoScore: number;
  citationWinRate: number;
  shareOfVoice: number;
  totalWinningQueries: number;
  totalCompetitorQueries: number;
  clusterBreakdown: { cluster: string; queriesCount: number; winRate: number }[];
  modelPerformance: { model: string; engine: string; winRate: number; topStrength: string }[];
  auditedQueries: AuditedQueryItem[];
  topCompetitors: { name: string; share: number | null; strongIn: string }[];
  strategicFixes: string[];
  estimated: true;
  method: 'ai-estimate';
  generatedAt: string;
}

const CATEGORIES = ['Best for', 'Pricing', 'Comparison', 'How-to', 'Alternatives', 'System Integrations'] as const;

const notConfigured = () =>
  NextResponse.json({ success: false, error: 'AI analysis is not configured yet', notConfigured: true }, { status: 503 });
const aiFailed = () => NextResponse.json({ success: false, error: 'AI analysis failed. Please try again.' }, { status: 502 });

const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

// Long AI generations (with a retry) need more than the default time.
export const maxDuration = 120;

export async function POST(req: NextRequest) {
  try {
    const g = await requirePaidUser();
    if (g.response) return g.response;
    const limited = rateLimit(`aeo-batch:${g.user.email}`, 10, 60_000);
    if (limited) return limited;

    const body = await readJson(req);
    if (!body) return badRequest('Invalid request body');

    const cleanDomain = normalizeDomain(body.domain);

    const notOwn = assertOwnDomain(g.user, cleanDomain);

    if (notOwn) return notOwn;
    if (!cleanDomain) return badRequest('A valid domain is required');
    const cleanBrand = str(body.brandName, 120);
    if (!cleanBrand) return badRequest('Brand name is required');
    const cleanIndustry = str(body.industry, 160);
    const targetMarket = str(body.targetMarket, 120);
    const numPrompts = [10, 30, 50, 100, 200].includes(Number(body.promptCount)) ? Number(body.promptCount) : 30;

    const token = process.env.AWS_BEARER_TOKEN_BEDROCK || process.env.VITE_BEDROCK_API_KEY;
    if (!token) return notConfigured();
    process.env.AWS_BEARER_TOKEN_BEDROCK = token;
    const client = new BedrockRuntimeClient({ region: 'us-east-1' });

    const prompt = `You are an Answer Engine Optimization analyst. You cannot browse the web and you are not querying any AI product.
- Brand: ${JSON.stringify(cleanBrand)}
- Domain: ${JSON.stringify(cleanDomain)}
- Industry: ${JSON.stringify(cleanIndustry || 'not specified')}
- Target market: ${JSON.stringify(targetMarket || 'not specified')}

Write ${numPrompts} distinct, unbranded buyer prompts people type into AI assistants for this category, and for each ESTIMATE from your own knowledge whether the brand is likely to be mentioned.

Honesty rules:
- If you don't recognise the brand, mark it "Citation Gap".
- WINNING_COMPETITOR must be a real company you believe is commonly recommended, or "Unknown". Never invent company names.
- EST_VOLUME is a rough guess like "est. 500/mo" or "unknown".

Output one line per prompt, pipe-separated, no header:
CATEGORY | CLUSTER | EST_VOLUME | STATUS | WINNING_COMPETITOR | QUERY_TEXT | GAP_REASON
CATEGORY one of: ${CATEGORIES.map((c) => `"${c}"`).join(', ')}.
STATUS one of: "Cited #1", "Position #2", "Position #3", "Citation Gap".

Then:
=== COMPETITORS ===
Competitor Name | Estimated share % or unknown | What they are strong in

=== FIXES ===
Action 1
Action 2
Action 3`;

    const candidateModels = ['us.anthropic.claude-haiku-4-5-20251001-v1:0', 'us.amazon.nova-pro-v1:0'];

    let queries: AuditedQueryItem[] = [];
    let competitors: { name: string; share: number | null; strongIn: string }[] = [];
    let fixes: string[] = [];
    const seen = new Set<string>();

    /** Parses one "CATEGORY | CLUSTER | ... | QUERY_TEXT | GAP_REASON" line into `items`; returns false if it isn't one. */
    const parseQueryLine = (line: string, items: AuditedQueryItem[]): boolean => {
      const parts = line.split('|').map((p) => p.trim());
      if (parts.length < 6) return false;
      const [catRaw, cluster, vol, statusRaw, competitorRaw, queryRaw, gap] = parts;
      const queryText = queryRaw.replace(/^["']|["']$/g, '').slice(0, 300);
      const key = queryText.toLowerCase();
      if (!queryText || seen.has(key) || /^query_text$/i.test(queryText)) return false;
      seen.add(key);

      const category = ((CATEGORIES as readonly string[]).includes(catRaw) ? catRaw : 'Best for') as AuditedQueryItem['category'];
      const s = statusRaw.toLowerCase();
      const status: AuditedQueryItem['status'] = s.includes('#1')
        ? 'Cited #1'
        : s.includes('#2')
        ? 'Position #2'
        : s.includes('#3')
        ? 'Position #3'
        : 'Citation Gap';
      const isWinning = status !== 'Citation Gap';
      const competitor = competitorRaw && !/^unknown$/i.test(competitorRaw) ? competitorRaw.slice(0, 120) : 'Unknown';
      const pos = isWinning ? `Likely mentioned (${status})` : competitor !== 'Unknown' ? `${competitor} likely cited` : 'Not likely cited';
      const estimate = { cited: isWinning, position: pos };

      items.push({
        id: `q-${items.length + 1}`,
        query: queryText,
        category,
        cluster: cluster.slice(0, 80) || category,
        intentRationale: '',
        estVolume: vol && !/^unknown$/i.test(vol) ? vol.slice(0, 30) : 'unknown',
        status,
        gemini: estimate,
        chatgpt: estimate,
        perplexity: estimate,
        claude: estimate,
        topCompetitorCited: isWinning ? cleanBrand : competitor,
        modelSnippet: isWinning
          ? `AI estimate: ${cleanBrand} is likely to be mentioned for this prompt.`
          : `AI estimate: ${cleanBrand} is unlikely to be mentioned${competitor !== 'Unknown' ? `; ${competitor} is more likely` : ''}.`,
        gapReason: gap ? gap.slice(0, 400) : undefined
      });
      return true;
    };

    const ask = async (modelId: string, text: string) => {
      const res = await client.send(
        new ConverseCommand({
          modelId,
          messages: [{ role: 'user', content: [{ text }] }],
          inferenceConfig: { maxTokens: 8192, temperature: 0.2 }
        })
      );
      return res.output?.message?.content?.[0]?.text?.trim() || '';
    };

    let workingModel: string | null = null;
    for (const modelId of candidateModels) {
      try {
        const rawText = await ask(modelId, prompt);
        if (!rawText) continue;

        const parsedItems: AuditedQueryItem[] = [];
        const parsedCompetitors: typeof competitors = [];
        const parsedFixes: string[] = [];
        seen.clear();
        let section: 'QUERIES' | 'COMPETITORS' | 'FIXES' = 'QUERIES';

        for (const line of rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) {
          if (line.includes('=== COMPETITORS ===')) { section = 'COMPETITORS'; continue; }
          if (line.includes('=== FIXES ===')) { section = 'FIXES'; continue; }

          if (section === 'QUERIES' && line.includes('|')) {
            parseQueryLine(line, parsedItems);
          } else if (section === 'COMPETITORS' && line.includes('|')) {
            const [cName, cShare, cStrength] = line.split('|').map((p) => p.trim());
            const share = parseInt(cShare, 10);
            if (cName && !/^competitor name$/i.test(cName)) {
              parsedCompetitors.push({
                name: cName.slice(0, 120),
                share: Number.isFinite(share) ? Math.max(0, Math.min(100, share)) : null,
                strongIn: (cStrength || '').slice(0, 200)
              });
            }
          } else if (section === 'FIXES' && line.length > 5) {
            parsedFixes.push(line.replace(/^[0-9.\-*)\s]+/, '').slice(0, 400));
          }
        }

        if (parsedItems.length > 0) {
          queries = parsedItems.slice(0, numPrompts);
          competitors = parsedCompetitors.slice(0, 8);
          fixes = parsedFixes.slice(0, 8);
          workingModel = modelId;
          break;
        }
      } catch (mErr) {
        console.warn('[AEO batch-audit] model failed', modelId, (mErr as Error).name);
      }
    }

    // The model sometimes returns fewer usable lines than asked (malformed or duplicate rows).
    // Ask for the missing ones (up to 2 top-up calls); whatever is still missing is reported via requestedPromptCount.
    for (let attempt = 0; workingModel && queries.length > 0 && queries.length < numPrompts && attempt < 2; attempt++) {
      const missing = numPrompts - queries.length;
      const topUp = `${prompt.split('Output one line per prompt')[0]}
Already covered (do NOT repeat these):
${queries.map((q) => `- ${q.query}`).join('\n')}

Write exactly ${missing} NEW distinct prompts. Output only those lines, pipe-separated, no header, nothing else:
CATEGORY | CLUSTER | EST_VOLUME | STATUS | WINNING_COMPETITOR | QUERY_TEXT | GAP_REASON
CATEGORY one of: ${CATEGORIES.map((c) => `"${c}"`).join(', ')}.
STATUS one of: "Cited #1", "Position #2", "Position #3", "Citation Gap".`;
      try {
        const rawText = await ask(workingModel, topUp);
        const before = queries.length;
        for (const line of rawText.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.includes('|'))) {
          if (queries.length >= numPrompts) break;
          parseQueryLine(line, queries);
        }
        if (queries.length === before) break; // no progress; stop retrying
      } catch (mErr) {
        console.warn('[AEO batch-audit] top-up failed', workingModel, (mErr as Error).name);
        break;
      }
    }

    if (!queries.length) return aiFailed();

    const total = queries.length;
    const winning = queries.filter((q) => q.status !== 'Citation Gap').length;
    const topCited = queries.filter((q) => q.status === 'Cited #1').length;
    const winRate = Math.round((winning / total) * 100);

    const clusters = new Map<string, { count: number; wins: number }>();
    for (const q of queries) {
      const c = clusters.get(q.cluster) || { count: 0, wins: 0 };
      c.count++;
      if (q.status !== 'Citation Gap') c.wins++;
      clusters.set(q.cluster, c);
    }
    const clusterBreakdown = Array.from(clusters.entries())
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, 5)
      .map(([cluster, c]) => ({ cluster, queriesCount: c.count, winRate: Math.round((c.wins / c.count) * 100) }));

    const auditResult: BatchAuditResult = {
      promptCount: total,
      requestedPromptCount: numPrompts,
      overallAeoScore: winRate,
      citationWinRate: winRate,
      shareOfVoice: Math.round((topCited / total) * 100),
      totalWinningQueries: winning,
      totalCompetitorQueries: total - winning,
      clusterBreakdown,
      // One model produced every estimate, so there is no real per-engine breakdown to report.
      modelPerformance: [],
      auditedQueries: queries,
      topCompetitors: competitors,
      strategicFixes: fixes,
      estimated: true,
      method: 'ai-estimate',
      generatedAt: new Date().toISOString()
    };

    return NextResponse.json({ success: true, estimated: true, method: 'ai-estimate', data: auditResult });
  } catch (err) {
    return errorResponse(err);
  }
}
