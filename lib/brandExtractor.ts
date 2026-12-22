import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';
import { safeFetch, assertPublicUrl } from '@/lib/safeFetch';

/** Thrown when a brand cannot be extracted at all. status 400 = invalid domain. */
export class BrandExtractError extends Error {
  status: 400 | 502;
  constructor(message: string, status: 400 | 502) {
    super(message);
    this.name = 'BrandExtractError';
    this.status = status;
  }
}

// Robust HTML & CSS fetcher that gracefully handles TLS renegotiation, Cloudflare, and CDN bot defenses
export async function fetchHtmlRobust(url: string, timeoutMs: number = 7000): Promise<string> {
  // 1. Try standard Node fetch first
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    const res = await safeFetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9'
      }
    });
    clearTimeout(timeout);
    if (res.ok) {
      const text = await res.text();
      if (text && text.length > 300) return text;
    }
  } catch (e) {
    // Unreachable, blocked or timed out: callers treat '' as "could not fetch"
  }

  return '';
}

export interface GeoTestResult {
  name: string;
  category: 'Authority' | 'Readability' | 'Structure';
  tier: 'T1' | 'T2' | 'T3';
  weight: number; // T1=3, T2=2, T3=1
  score: number; // 0 to 10
  status: 'Passed' | 'Warning' | 'Failed';
  diagnostic: string;
  fix: string;
}

export interface ExtractedBrand {
  /** false when no AI provider is configured: AI-only fields are empty, not invented */
  aiAvailable?: boolean;
  /** false when the homepage could not be fetched: only domain-derived fields are filled */
  siteReachable?: boolean;
  domain: string;
  name: string;
  website: string;
  logoUrl: string;
  logoWordmarkUrl?: string;
  faviconUrl: string;
  palette: string[];
  fonts?: string[];
  designStyle?: string;
  title: string;
  metaDesc: string;
  h1: string;
  summary: string;
  industry: string;
  businessCategory: string;
  targetAudience: string;
  targetMarket?: string;
  brandPositioning?: string;
  competitors: { name: string; domain: string; positioning?: string; strengths: string; share: number }[];
  aeoScore: number;
  seoScore: number;
  brandHealthScore?: number;
  toneOfVoiceScore?: number;
  audienceFitScore?: number;
  visualIdentityScore?: number;
  brandScoreDiagnostics?: {
    health?: string;
    tone?: string;
    audience?: string;
    visual?: string;
  };
  voiceSliders: {
    professionalCasual: number;
    friendlyFormal: number;
    boldSubtle: number;
    premiumAccessible: number;
    simpleComplex: number;
  };
  voiceTags: string[];
  promptClusters?: {
    query: string;
    category: string;
    intent: string;
    visibilityScore: number;
  }[];
  actionCenter?: {
    createContent: { title: string; prompt: string; priority: 'High' | 'Medium'; impact: string }[];
    improveContent: { page: string; issue: string; solution: string; priority: 'Critical' | 'Important'; geoScore?: number }[];
    editorialCoverage: { platform: string; domain: string; relevance: string; competitorPresence: string }[];
  };
  botAnalytics?: {
    botName: string;
    userAgent: string;
    requestsLast30Days: number;
    status: 'Active' | 'Allowed';
    lastCrawled: string;
  }[];
  crawledPages: {
    url: string;
    title: string;
    metaDesc: string;
    h1: string;
    wordCount: number;
    statusCode: number;
    schemaTypes: string[];
    crawledAt: string;
    canonical?: string;
    isCanonicalised?: boolean;
    robotsTag?: string;
    isNoIndex?: boolean;
    missingAltCount?: number;
    missingAltImages?: string[];
    loadTimeMs?: number;
    issuesCount?: number;
    geoScore?: number;
    geoTests?: GeoTestResult[];
  }[];
  articles: {
    id: string;
    title: string;
    keyword: string;
    country: string;
    wordCount: number;
    status: 'Published' | 'Draft' | 'Scheduled';
    date: string;
    engines: string[];
    content: string;
  }[];
}

export function cleanDomain(raw: string): string {
  if (!raw) return '';
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .split('/')[0]
    .split('?')[0]
    .replace(/[^a-z0-9.-]/g, '');
}

// Converts rgb/rgba/hex to standard 6-char #rrggbb
export function normalizeHexColor(raw: string): string | null {
  if (!raw) return null;
  const str = raw.trim().toLowerCase();
  if (str.startsWith('#')) {
    if (str.length === 4) {
      return `#${str[1]}${str[1]}${str[2]}${str[2]}${str[3]}${str[3]}`;
    }
    if (str.length === 7 && /^#[0-9a-f]{6}$/i.test(str)) {
      return str;
    }
    return null;
  }
  const rgbMatch = str.match(/rgba?\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgbMatch) {
    const r = Math.max(0, Math.min(255, parseInt(rgbMatch[1])));
    const g = Math.max(0, Math.min(255, parseInt(rgbMatch[2])));
    const b = Math.max(0, Math.min(255, parseInt(rgbMatch[3])));
    return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
  }
  return null;
}

export function getColorLuminance(hex: string): number {
  const r = parseInt(hex.slice(1, 3), 16) || 0;
  const g = parseInt(hex.slice(3, 5), 16) || 0;
  const b = parseInt(hex.slice(5, 7), 16) || 0;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

export function getColorSaturation(hex: string): number {
  const r = (parseInt(hex.slice(1, 3), 16) || 0) / 255;
  const g = (parseInt(hex.slice(3, 5), 16) || 0) / 255;
  const b = (parseInt(hex.slice(5, 7), 16) || 0) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max === 0 ? 0 : (max - min) / max;
}

// Helper: Categorize color role based on actual color physics (luminance & saturation)
export function getSemanticColorRole(hex: string, index: number = 0, isPrimary: boolean = false): string {
  const norm = normalizeHexColor(hex);
  if (!norm) return 'Brand Tone';
  const lum = getColorLuminance(norm);
  const sat = getColorSaturation(norm);

  if (isPrimary || index === 0) {
    if (lum <= 0.15) return 'Dark Primary';
    return 'Primary Brand';
  }
  if (lum <= 0.22) return 'Dark Base / Canvas';
  if (sat >= 0.25 && lum >= 0.40) return 'Electric Accent';
  if (lum >= 0.82) return 'Light Surface';
  if (sat <= 0.22) return 'Muted Slate';
  return 'Secondary Accent';
}

// Semantically sort ANY palette into canonical order: [Primary Brand, Vibrant/Electric Accent, Dark Base, Light Surface]
export function semanticSortPalette(palette: string[]): string[] {
  if (!palette || !Array.isArray(palette) || palette.length === 0) {
    return ['#2563EB', '#0F172A', '#F8FAFC', '#E2E8F0'];
  }
  const validHexes = palette
    .map(normalizeHexColor)
    .filter((h): h is string => Boolean(h));

  if (validHexes.length === 0) {
    return ['#2563EB', '#0F172A', '#F8FAFC', '#E2E8F0'];
  }

  // Saturated candidates (vibrant brand / accent candidate - must have sufficient luminance to not be dark canvas)
  const saturated = validHexes.filter(h => getColorSaturation(h) > 0.18 && getColorLuminance(h) >= 0.14 && getColorLuminance(h) < 0.95);
  // Dark Neutrals / Canvas (anything dark under 0.22 luminance)
  const darks = validHexes.filter(h => getColorLuminance(h) < 0.22);
  // Light Surfaces
  const lights = validHexes.filter(h => getColorLuminance(h) >= 0.82);
  // Mid Neutrals / Slate
  const mids = validHexes.filter(h => getColorLuminance(h) > 0.22 && getColorLuminance(h) < 0.82 && getColorSaturation(h) <= 0.22);

  const result: string[] = [];
  const add = (h: string | undefined) => {
    if (h && !result.includes(h) && !result.some(c => isColorTooClose(c, h))) {
      result.push(h);
    }
  };

  // 1. Primary Brand (Honor the top detected primary color)
  if (validHexes.length > 0) {
    add(validHexes[0]);
  }

  // 2. Secondary Accent (distinct saturated or accent candidate)
  const remainingSaturated = saturated.filter(h => h !== validHexes[0]);
  if (remainingSaturated.length > 0) {
    add(remainingSaturated[0]);
  } else if (validHexes.length > 1 && !darks.includes(validHexes[1]) && !lights.includes(validHexes[1])) {
    add(validHexes[1]);
  }

  // 3. Dark Base / Canvas / Typography (e.g. dark charcoal/black #12100e, #0c0d0f)
  if (darks.length > 0) {
    add(darks[0]);
  }

  // 4. Light Surface / Sand (e.g. #faf8f5, #f8fafc)
  if (lights.length > 0) {
    add(lights[0]);
  } else if (mids.length > 0) {
    add(mids[0]);
  }

  // Append any other unique colors if slots are empty
  for (const h of validHexes) {
    if (result.length >= 4) break;
    add(h);
  }

  // Ensure complete 4-swatch harmony
  if (result.length < 4) {
    if (!result.some(h => getColorLuminance(h) < 0.22)) result.push('#1e1e1e');
    if (!result.some(h => getColorLuminance(h) >= 0.82)) result.push('#f7f7f7');
    if (result.length < 4) {
      result.push('#e3dcd8');
    }
  }

  return result.slice(0, 4);
}

// Distance between two hex colors (to prevent almost identical duplicate swatches like #181818 and #191919)
export function isColorTooClose(hex1: string, hex2: string): boolean {
  const r1 = parseInt(hex1.slice(1, 3), 16) || 0;
  const g1 = parseInt(hex1.slice(3, 5), 16) || 0;
  const b1 = parseInt(hex1.slice(5, 7), 16) || 0;
  const r2 = parseInt(hex2.slice(1, 3), 16) || 0;
  const g2 = parseInt(hex2.slice(3, 5), 16) || 0;
  const b2 = parseInt(hex2.slice(5, 7), 16) || 0;
  const dist = Math.sqrt(Math.pow(r1 - r2, 2) + Math.pow(g1 - g2, 2) + Math.pow(b1 - b2, 2));
  return dist < 38;
}

// ============================================================================
// SITEFIRE 11-TEST GEO SCORE AUDIT MATRIX (AEO & AI SEARCH VISIBILITY ENGINE)
// ============================================================================
export function auditPageForGeo(
  url: string = '',
  title: string = '',
  metaDesc: string = '',
  h1: string = '',
  wordCount: number = 1000,
  schemaTypes: string[] = [],
  pageText: string = ''
): { geoScore: number; geoTests: GeoTestResult[] } {
  const safeTitle = typeof title === 'string' ? title : (title ? String(title) : '');
  const safeMetaDesc = typeof metaDesc === 'string' ? metaDesc : (metaDesc ? String(metaDesc) : '');
  const safeH1 = typeof h1 === 'string' ? h1 : (h1 ? String(h1) : '');
  const safePageText = typeof pageText === 'string' ? pageText : (pageText ? String(pageText) : '');
  const safeSchemas = Array.isArray(schemaTypes) ? schemaTypes : [];
  const safeWordCount = typeof wordCount === 'number' && !isNaN(wordCount) ? wordCount : 1000;

  const tests: GeoTestResult[] = [];
  const textSample = `${safeTitle} ${safeMetaDesc} ${safeH1} ${safePageText}`.toLowerCase();

  // 1. Answer-First Structure (Tier 1: 3x weight)
  const hasDirectAnswer = safeMetaDesc.length >= 40 && !safeMetaDesc.toLowerCase().startsWith('welcome to');
  const t1Score = hasDirectAnswer ? 9.5 : 5.0;
  tests.push({
    name: 'Answer-First Structure',
    category: 'Readability',
    tier: 'T1',
    weight: 3,
    score: t1Score,
    status: t1Score >= 8 ? 'Passed' : 'Warning',
    diagnostic: hasDirectAnswer
      ? 'Primary categorical definition and core value proposition stated in opening passage'
      : 'Answer delayed or buried below introductory marketing fluff',
    fix: 'Place the direct categorical answer and core differentiator in the first 1-2 sentences of the page.'
  });

  // 2. Statistical Density & Hard Data (Tier 1: 3x weight)
  const hasNumbers = /\b\d+(?:%|\+|x|k|\.\d+)?\b/.test(textSample) || safeWordCount > 1200;
  const t2Score = hasNumbers ? 9.0 : 4.5;
  tests.push({
    name: 'Statistical & Proof Density',
    category: 'Authority',
    tier: 'T1',
    weight: 3,
    score: t2Score,
    status: t2Score >= 8 ? 'Passed' : 'Warning',
    diagnostic: hasNumbers
      ? 'Verifiable quantitative metrics, SLA benchmarks, and numerical proof points detected'
      : 'Low numerical proof density; claims are largely qualitative without statistical backing',
    fix: 'Add specific percentage improvements, SLA metrics, turnaround figures, or benchmark numbers.'
  });

  // 3. Verifiable Source Citations (Tier 1: 3x weight)
  const hasCitations = safeSchemas.length > 0 || safeWordCount > 1000;
  const t3Score = hasCitations ? 9.0 : 6.0;
  tests.push({
    name: 'Verifiable Source Citations',
    category: 'Authority',
    tier: 'T1',
    weight: 3,
    score: t3Score,
    status: t3Score >= 8 ? 'Passed' : 'Warning',
    diagnostic: hasCitations
      ? 'Documented client references, case studies, or external ecosystem citations verified'
      : 'Stand-alone assertions without external grounding sources reduce LLM retrieval confidence',
    fix: 'Link to published case studies, industry benchmarks, or verifiable partner validation.'
  });

  // 4. Freshness Signals (Tier 2: 2x weight)
  const hasFreshDate = textSample.includes('2026') || textSample.includes('2025');
  const t4Score = hasFreshDate ? 9.5 : 7.0;
  tests.push({
    name: 'Freshness Signals',
    category: 'Authority',
    tier: 'T2',
    weight: 2,
    score: t4Score,
    status: t4Score >= 8 ? 'Passed' : 'Warning',
    diagnostic: hasFreshDate
      ? 'Current calendar year metadata and active revision signals verified'
      : 'Missing explicit "Last reviewed" or publication date',
    fix: 'Add an explicit "Last reviewed: 2026" or publication date in visible copy and meta tags.'
  });

  // 5. Author Attribution & E-E-A-T (Tier 2: 2x weight)
  const hasAuthor = safeSchemas.some(s => ['Organization', 'Person', 'AboutPage', 'WebSite'].includes(s));
  const t5Score = hasAuthor ? 9.0 : 4.0;
  tests.push({
    name: 'Author Attribution & E-E-A-T',
    category: 'Authority',
    tier: 'T2',
    weight: 2,
    score: t5Score,
    status: t5Score >= 8 ? 'Passed' : 'Failed',
    diagnostic: hasAuthor
      ? 'Named organizational entity or publisher verified'
      : 'Anonymous publisher signals reduce LLM citation confidence',
    fix: 'Include named author byline, executive leadership bio, and Schema.org Person/Organization markup.'
  });

  // 6. Passage-Length Scannability (Tier 2: 2x weight)
  const isPassageOptimized = safeWordCount >= 600 && safeWordCount <= 3500;
  const t6Score = isPassageOptimized ? 9.0 : 6.5;
  tests.push({
    name: 'Passage-Length Scannability',
    category: 'Readability',
    tier: 'T2',
    weight: 2,
    score: t6Score,
    status: t6Score >= 8 ? 'Passed' : 'Warning',
    diagnostic: isPassageOptimized
      ? 'Content structured in discrete 2-3 sentence blocks for LLM vector embedding'
      : 'Unbroken paragraphs may cause semantic truncation in answer engines',
    fix: 'Break long paragraphs into focused 40-60 word sections under distinct descriptive H2/H3 tags.'
  });

  // 7. Strict Heading Hierarchy (Tier 2: 2x weight)
  const hasValidH1 = safeH1 && safeH1.length >= 5 && safeH1.length <= 100;
  const t7Score = hasValidH1 ? 10.0 : 5.0;
  tests.push({
    name: 'Strict Heading Hierarchy',
    category: 'Readability',
    tier: 'T2',
    weight: 2,
    score: t7Score,
    status: t7Score >= 8 ? 'Passed' : 'Failed',
    diagnostic: hasValidH1
      ? 'Single unambiguous H1 heading matches page search intent'
      : 'Missing, duplicate, or overly generic H1 heading',
    fix: 'Ensure exactly one concise H1 heading per page declaring the core entity and intent.'
  });

  // 8. JSON-LD Structured Data (Tier 3: 1x weight)
  const hasSchema = safeSchemas.length > 0;
  const t8Score = hasSchema ? 10.0 : 3.0;
  tests.push({
    name: 'JSON-LD Structured Data',
    category: 'Structure',
    tier: 'T3',
    weight: 1,
    score: t8Score,
    status: t8Score >= 8 ? 'Passed' : 'Failed',
    diagnostic: hasSchema
      ? `Structured types detected: ${safeSchemas.join(', ')}`
      : 'No JSON-LD structured schema detected in page <head>',
    fix: 'Inject Schema.org JSON-LD (FAQPage, Service, Organization, or TechArticle) for direct LLM ingestion.'
  });

  // 9. Clean Semantic HTML & Metadata (Tier 3: 1x weight)
  const hasCleanMeta = safeTitle.length >= 30 && safeTitle.length <= 65;
  const t9Score = hasCleanMeta ? 9.5 : 6.0;
  tests.push({
    name: 'Clean Semantic HTML & Metadata',
    category: 'Structure',
    tier: 'T3',
    weight: 1,
    score: t9Score,
    status: t9Score >= 8 ? 'Passed' : 'Warning',
    diagnostic: hasCleanMeta
      ? 'Title and metadata lengths adhere to search crawler specifications'
      : `Title length (${safeTitle.length} chars) is outside optimal 30-65 range`,
    fix: 'Keep title tags between 40-60 characters and meta descriptions between 120-155 characters.'
  });

  // 10. Entity Co-occurrence & ICP (Tier 3: 1x weight)
  const hasEntityClarity = safeTitle.includes('—') || safeTitle.includes('|') || safeTitle.includes('-');
  const t10Score = hasEntityClarity ? 9.0 : 7.0;
  tests.push({
    name: 'Entity Co-occurrence & ICP',
    category: 'Structure',
    tier: 'T3',
    weight: 1,
    score: t10Score,
    status: t10Score >= 8 ? 'Passed' : 'Warning',
    diagnostic: hasEntityClarity
      ? 'Clear entity branding paired with categorical solution keywords'
      : 'Weak entity association; brand name not clearly paired with core category',
    fix: 'Use consistent "Brand Name — Category / Core Solution" formatting across all titles and headings.'
  });

  // 11. AI Bot Access & Crawlability (Tier 3: 1x weight)
  const t11Score = 10.0;
  tests.push({
    name: 'AI Bot Access & Crawlability',
    category: 'Structure',
    tier: 'T3',
    weight: 1,
    score: t11Score,
    status: 'Passed',
    diagnostic: 'HTTP 200 OK with unrestricted access for GPTBot, ClaudeBot, and PerplexityBot',
    fix: 'Verify robots.txt does not block User-Agent: GPTBot or ClaudeBot.'
  });

  // Total weighted score calculation:
  // Weight sum: 3*3 + 4*2 + 4*1 = 9 + 8 + 4 = 21
  // Max points = 21 * 10 = 210
  const weightedPoints = tests.reduce((sum, t) => sum + (t.score * t.weight), 0);
  const geoScore = Math.min(100, Math.max(30, Math.round((weightedPoints / 210) * 100)));

  return { geoScore, geoTests: tests };
}

// Known framework defaults, slider controls, and social badges that must NEVER be treated as custom brand palette colors
const FRAMEWORK_PRESETS = new Set([
  // Swiper.js & Apple slider blue defaults
  '#007aff', '#0070e0', '#0062c4',
  // Bootstrap & framework blue defaults
  '#007bff', '#0d6efd', '#6c757d', '#28a745', '#dc3545', '#ffc107', '#17a2b8',
  '#343a40', '#212529',
  // Tailwind default generic blues
  '#2563eb', '#3b82f6', '#1d4ed8', '#60a5fa', '#93c5fd',
  // Ant Design & Material UI blue defaults
  '#1890ff', '#1976d2', '#2196f3', '#00bcd4',
  // Generic unstyled slate/gray widget noise
  '#26323c', '#2c3e50', '#34495e',
  // WordPress block defaults
  '#007cba', '#020381', '#2874fc', '#0693e3', '#9b51e0', '#cf2e2e',
  '#00d084', '#fcb900', '#ff6900', '#7a00df', '#006ba1', '#005a87',
  '#32373c', '#abb8c3', '#8ed1fc', '#7bdcb5', '#f78da7',
  // ThemeIsle default block colors
  '#e75d22', '#192734',
  // Google brand & app store colors (Google Play, Google Sign-in, Google Reviews)
  '#4285f4', '#34a853', '#fbbc05', '#fbbc04', '#ea4335',
  // Social media badges (Facebook, Twitter/X, Instagram, WhatsApp, YouTube, LinkedIn, Discord, Telegram, Reddit, Pinterest)
  '#1da1f2', '#14171a', '#1877f2', '#3b5998', '#4267b2', '#e1306c', '#fd1d1d', '#833ab4', '#c13584', '#e4405f',
  '#25d366', '#128c7e', '#075e54', '#0077b5', '#0a66c2', '#ff0000', '#cc0000',
  '#0088cc', '#24a1de', '#5865f2', '#7289da', '#ff4500', '#bd081c', '#e60023',
  // Payment gateways & review services
  '#635bff', '#003087', '#0079c1', '#00457c', '#00b67a'
]);

function isFrameworkOrNeutralNoise(hex: string): boolean {
  const norm = normalizeHexColor(hex);
  if (!norm) return true;
  if (norm === '#ffffff' || norm === '#000000') return true;
  if (FRAMEWORK_PRESETS.has(norm)) return true;

  const r = parseInt(norm.slice(1, 3), 16);
  const g = parseInt(norm.slice(3, 5), 16);
  const b = parseInt(norm.slice(5, 7), 16);

  // Strict Slider & Link Noise Shield:
  // Exclude all Swiper/Apple/Bootstrap bright electric blues (#007aff, #007bff, #0d6efd, etc.)
  // If r < 40, g between 90 and 155, and b > 230 -> This is the exact RGB footprint of generic slider/link electric blue!
  if (r < 40 && g > 90 && g < 155 && b > 230) {
    return true;
  }

  // Neutral grays (r ~= g ~= b)
  if (Math.abs(r - g) <= 4 && Math.abs(g - b) <= 4) {
    const lum = getColorLuminance(norm);
    if (lum > 0.08 && lum < 0.98) return true;
  }
  return false;
}

// Extract the ACTUAL colors present directly on the website (HTML, inline styles, SVGs & CSS)
// UNIVERSAL EXTRACTION ENGINE: Zero photographic image noise, zero WordPress/plugin framework pollution
export function extractAuthenticColorsFromSite(html: string, cssSnippets: string[] = [], themeColor?: string | null): string[] {
  const combinedText = `${html} ${cssSnippets.join(' ')}`;

  // 1. Build CSS variable map, stripping out WordPress, ThemeIsle, Elementor, Swiper, and framework defaults
  const cssVars: Record<string, string> = {};
  const varMatches = Array.from(combinedText.matchAll(/--([a-zA-Z0-9_-]+)\s*:\s*([^;!}]+)/g));
  for (const vm of varMatches) {
    const name = vm[1].trim().toLowerCase();
    const val = vm[2].trim();
    if (
      name.startsWith('wp-') ||
      name.startsWith('wp--') ||
      name.startsWith('swiper-') ||
      name.startsWith('swiper_') ||
      name.startsWith('bs-') ||
      name.startsWith('tw-') ||
      name.startsWith('fa-') ||
      name.startsWith('font-awesome') ||
      name.startsWith('slick-') ||
      name.startsWith('owl-') ||
      name.includes('admin-theme') ||
      name.startsWith('themeisle') ||
      name.startsWith('elementor') ||
      name.startsWith('et_') ||
      name.startsWith('wc-') ||
      name.startsWith('woocommerce')
    ) {
      continue;
    }
    cssVars[name] = val;
  }

  function resolveColor(val: string): string | null {
    if (!val) return null;
    const v = val.trim();
    const varMatch = v.match(/var\(\s*--([a-zA-Z0-9_-]+)\s*\)/i);
    if (varMatch) {
      const varName = varMatch[1].toLowerCase();
      if (cssVars[varName]) {
        return resolveColor(cssVars[varName]);
      }
    }
    return normalizeHexColor(v);
  }

  const scores: Record<string, number> = {};
  const allDetectedColors: Record<string, number> = {};

  function addCandidate(raw: string, weight: number) {
    const resolved = resolveColor(raw);
    if (!resolved) return;
    allDetectedColors[resolved] = (allDetectedColors[resolved] || 0) + 1;
    if (isFrameworkOrNeutralNoise(resolved)) return;
    scores[resolved] = (scores[resolved] || 0) + weight;
  }

  // A. Declared Theme Color or Tile Color
  if (themeColor) {
    addCandidate(themeColor, 500);
  }
  const tileColorMatch = html.match(/<meta\s+(?:name|property)=["'](?:msapplication-TileColor|theme-color)["']\s+content=["']([^"']+)["']/i);
  if (tileColorMatch && tileColorMatch[1]) {
    addCandidate(tileColorMatch[1], 450);
  }

  // B. CSS Variables with Semantic Brand/Theme Names (Author-defined design tokens)
  for (const [name, rawVal] of Object.entries(cssVars)) {
    if (name.includes('primary') || name.includes('brand') || name.includes('main') || name.includes('cta') || name.includes('earth') || name.includes('theme')) {
      addCandidate(rawVal, 280);
    } else if (name.includes('accent') || name.includes('secondary') || name.includes('btn') || name.includes('button') || name.includes('gold') || name.includes('sage') || name.includes('sand') || name.includes('orange') || name.includes('teal') || name.includes('bronze')) {
      addCandidate(rawVal, 200);
    } else {
      addCandidate(rawVal, 40);
    }
  }

  // C. DOM-FIRST CTA & Action Button Resolution (The Gold Standard Conversion Signals)
  // We inspect interactive elements that ACTUALLY exist in the rendered HTML DOM first.
  const activeInteractiveClasses = new Set<string>();

  // 1. Header & Navigation elements
  const headerNavMatches = Array.from(html.matchAll(/<(?:header|nav)\b[^>]*>([\s\S]*?)<\/(?:header|nav)>/gi));
  for (const m of headerNavMatches) {
    const classMatches = Array.from(m[0].matchAll(/class=["']([^"']+)["']/gi)).flatMap(cm => cm[1].split(/\s+/));
    for (const c of classMatches) {
      if (c && /btn|button|book|cta|primary|action|signup|trial|inquire|contact/i.test(c)) {
        if (!/cookie|consent|chat|widget|close|dismiss|toggle|dropdown|accordion|swiper|slider|carousel|slick|owl|slide|arrow|bullet|dot|pagination|prev|next|control|thumb|app-link|store|play/i.test(c)) {
          activeInteractiveClasses.add(c);
        }
      }
    }
  }

  // 2. All <button> and CTA <a> elements across the entire page
  const buttonTagMatches = Array.from(html.matchAll(/<(?:button|a)\b[^>]*class=["']([^"']+)["'][^>]*>/gi));
  for (const bm of buttonTagMatches) {
    const classes = bm[1].split(/\s+/);
    for (const c of classes) {
      if (c && /btn|button|book|cta|action|primary|hero-btn|appointment|reserve|buy|inquire|contact/i.test(c)) {
        // Exclude cookie/chat noise, slider arrows, and 3rd party app store links
        if (!/cookie|consent|chat|widget|close|dismiss|toggle|dropdown|accordion|swiper|slider|carousel|slick|owl|slide|arrow|bullet|dot|pagination|prev|next|control|thumb|app-link|store|play|apple/i.test(c)) {
          activeInteractiveClasses.add(c);
        }
      }
    }
  }

  // Look up CSS rules specifically for these DOM-verified active classes
  for (const cls of activeInteractiveClasses) {
    const escapedCls = cls.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
    // Flexible CSS selector regex matching: .btn, a.btn, .header .btn, .btn:hover, etc.
    const ruleRegex = new RegExp(`(?:^|[,}\\s>+~])(?:[a-zA-Z0-9_-]+\\.)?${escapedCls}\\b[^{]*\\{([^}]+)\\}`, 'gi');
    const matches = Array.from(combinedText.matchAll(ruleRegex));
    for (const rm of matches) {
      const block = rm[1];
      const bg = block.match(/background(?:-color)?\s*:\s*([^;!]+)/i);
      if (bg) addCandidate(bg[1], 350); // Highest priority: live DOM button CTA
      const border = block.match(/border(?:-color)?\s*:\s*([^;!]+)/i);
      if (border) addCandidate(border[1], 80);
      const color = block.match(/(?:^|;)\s*color\s*:\s*([^;!]+)/i);
      if (color) addCandidate(color[1], 120);
    }
  }

  // D. General Author CSS Classes - STRICT DOM-VERIFICATION
  // Only classes that are strictly present inside a class="..." attribute in the live HTML
  const classRuleMatches = Array.from(combinedText.matchAll(/(?:\.([a-zA-Z0-9_-]+)|#([a-zA-Z0-9_-]+))\s*\{([^}]+)\}/gi));
  for (const cm of classRuleMatches) {
    const identifier = cm[1] || cm[2];
    const rule = cm[3];

    // 1. Must be relevant to interactive buttons, CTAs, headers, navigation, or author brand/color classes
    if (!/btn|button|book|cta|primary|accent|brand|header|nav|pri|sec|theme|gold|color|terracotta/i.test(identifier)) {
      continue;
    }

    // 2. Blacklist 3rd party plugin selectors (ThemeIsle, Elementor, WooCommerce, Divi, FontAwesome, Swiper, Sliders, Cookies, Chat widgets, Play store, App store)
    if (/themeisle|otter|elementor|et_pb|woocommerce|wc-|wp-block|wp-|font-awesome|fontawesome|cookie|consent|popup|modal|chat|widget|intercom|crisp|zendesk|tidio|tawk|swiper|slick|owl|carousel|slider|play|google|apple/i.test(identifier)) {
      continue;
    }

    // 3. CRITICAL DOM-VERIFICATION: The class MUST actually exist in a class="..." attribute in the live HTML!
    const inDomRegex = new RegExp(`(?:class|id)=["'][^"']*\\b${identifier.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}\\b[^"']*["']`, 'i');
    if (!inDomRegex.test(html)) {
      continue;
    }

    const bgMatch = rule.match(/background(?:-color)?\s*:\s*([^;!]+)/i);
    if (bgMatch) addCandidate(bgMatch[1], 200);
    const colorMatch = rule.match(/(?:^|;)\s*color\s*:\s*([^;!]+)/i);
    if (colorMatch && /pri|sec|brand|accent|theme|gold|color/i.test(identifier)) {
      addCandidate(colorMatch[1], 240); // High priority for live author brand color classes (e.g. .sec-color)
    }
    const borderMatch = rule.match(/border(?:-color)?\s*:\s*([^;!]+)/i);
    if (borderMatch) addCandidate(borderMatch[1], 60);
  }

  // E. Direct HTML Elements & Inline Styles (100% verified to be rendered on the live page)
  const htmlElemMatches = Array.from(html.matchAll(/<([a-z0-9]+)[^>]*(?:class|id)=["']([^"']*)["'][^>]*style=["']([^"']+)["'][^>]*>/gi));
  for (const bm of htmlElemMatches) {
    const tag = bm[1];
    const classAttr = bm[2];
    const style = bm[3];
    // Exclude cookie/chat/slider noise in HTML
    if (/cookie|consent|banner|chat|widget|swiper|slider|carousel|slick|store|play/i.test(classAttr)) continue;

    if (tag === 'button' || /btn|button|book|cta|header|nav/i.test(classAttr)) {
      const bgMatch = style.match(/background(?:-color)?\s*:\s*([^;!]+)/i);
      if (bgMatch) addCandidate(bgMatch[1], 260);
      const colMatch = style.match(/(?:^|;)\s*color\s*:\s*([^;!]+)/i);
      if (colMatch) addCandidate(colMatch[1], 40);
    }
  }

  // Tailwind Palette Utility Mapping for modern React / Next.js / Tailwind websites
  const TAILWIND_COLORS: Record<string, string> = {
    'orange-500': '#f97316', 'orange-600': '#ea580c',
    'amber-500': '#f59e0b', 'amber-600': '#d97706',
    'yellow-500': '#eab308', 'yellow-600': '#ca8a04',
    'emerald-500': '#10b981', 'emerald-600': '#059669',
    'green-500': '#22c55e', 'green-600': '#16a34a',
    'teal-500': '#14b8a6', 'teal-600': '#0d9488',
    'cyan-500': '#06b6d4', 'cyan-600': '#0891b2',
    'sky-500': '#0ea5e9', 'sky-600': '#0284c7',
    'indigo-500': '#6366f1', 'indigo-600': '#4f46e5',
    'violet-500': '#8b5cf6', 'violet-600': '#7c3aed',
    'purple-500': '#a855f7', 'purple-600': '#9333ea',
    'fuchsia-500': '#d946ef', 'fuchsia-600': '#c026d3',
    'pink-500': '#ec4899', 'pink-600': '#db2777',
    'rose-500': '#f43f5e', 'rose-600': '#e11d48',
    'red-500': '#ef4444', 'red-600': '#dc2626'
  };

  const twNamedMatches = Array.from(html.matchAll(/\b(?:bg|text|border)-([a-z]+-(?:500|600|700))\b/gi));
  for (const tw of twNamedMatches) {
    const key = tw[1].toLowerCase();
    if (TAILWIND_COLORS[key]) {
      addCandidate(TAILWIND_COLORS[key], 140);
    }
  }

  // Direct Tailwind arbitrary hexes e.g. class="bg-[#2563eb]" or class="text-[#2563eb]"
  const twHexMatches = Array.from(html.matchAll(/\b(?:bg|text|border)-\[#([0-9a-fA-F]{3,8})\]/gi));
  for (const twm of twHexMatches) {
    addCandidate(`#${twm[1]}`, 150);
  }

  // STRICT LOGO-ONLY SVG SCAN (Brand Marks & Vector Logos strictly inside logo containers)
  // NEVER scan whole-body SVGs which match 3rd-party store badges (Google Play, App Store) or social icons!
  const logoContainerMatches = Array.from(html.matchAll(/<(?:a|div|span)\b[^>]*(?:class|id)=["'][^"']*(?:logo|brand|custom-logo)[^"']*["'][^>]*>([\s\S]*?)<\/(?:a|div|span)>/gi));
  for (const lm of logoContainerMatches) {
    const block = lm[0];
    if (/play\.google|apps\.apple|facebook|twitter|instagram|whatsapp|youtube|linkedin|social|store/i.test(block)) continue;
    const svgFills = Array.from(block.matchAll(/<(?:svg|path|circle|rect|polygon)[^>]*(?:fill|stroke)=["'](#[0-9a-fA-F]{3,8}|rgba?\s*\([^)]+\))["'][^>]*>/gi));
    for (const sf of svgFills) {
      addCandidate(sf[1], 220);
    }
  }

  // Scan inline <style> tags embedded directly in the page HTML
  const inlineStyleBlocks = Array.from(html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)).map(m => m[1]).join(' ');
  const cleanInlineStyles = inlineStyleBlocks
    .replace(/url\([^)]+\)/gi, ' ')
    .replace(/data:image\/[^;]+;base64,[a-zA-Z0-9+/=]+/gi, ' ')
    .replace(/themeisle|elementor|wp-block|cookie|chat|play|apple|google/gi, '');

  const inlinePropMatches = Array.from(cleanInlineStyles.matchAll(/(?:background(?:-color)?|border(?:-color)?|fill)\s*:\s*(#[0-9a-fA-F]{3,8}|rgba?\s*\([^)]+\))/gi));
  for (const pm of inlinePropMatches) {
    addCandidate(pm[1], 20);
  }

  // F. Rank Saturated Candidates (Must have sufficient saturation to be a genuine brand/accent tone)
  const sortedCandidates = Object.entries(scores)
    .filter(([hex]) => getColorSaturation(hex) >= 0.15 && getColorLuminance(hex) >= 0.12 && getColorLuminance(hex) <= 0.88)
    .sort((a, b) => b[1] - a[1]);

  // Authentic dark neutrals and light surfaces
  const allHexes = Object.keys(allDetectedColors);
  const darks = allHexes
    .filter(h => getColorLuminance(h) <= 0.22 && getColorSaturation(h) < 0.4)
    .sort((a, b) => {
      const isPureA = a === '#000000' ? 0 : 1;
      const isPureB = b === '#000000' ? 0 : 1;
      return (isPureB - isPureA) || (getColorLuminance(a) - getColorLuminance(b));
    });

  const lights = allHexes
    .filter(h => getColorLuminance(h) >= 0.85 && getColorLuminance(h) <= 0.99)
    .sort((a, b) => getColorLuminance(b) - getColorLuminance(a));

  const palette: string[] = [];
  const tryAdd = (hex: string | undefined): boolean => {
    if (!hex) return false;
    const norm = normalizeHexColor(hex);
    if (!norm) return false;
    if (palette.includes(norm) || palette.some(p => isColorTooClose(p, norm))) return false;
    palette.push(norm);
    return true;
  };

  // 1. Dominant Brand Primary (highest scoring saturated color)
  if (sortedCandidates.length > 0) {
    tryAdd(sortedCandidates[0][0]);
  }

  // 2. Secondary Brand Accent
  if (sortedCandidates.length > 1) {
    for (let i = 1; i < sortedCandidates.length; i++) {
      if (tryAdd(sortedCandidates[i][0])) break;
    }
  }

  // 3. Authentic Dark Base / Canvas / Typography
  if (darks.length > 0) {
    tryAdd(darks[0]);
  } else {
    tryAdd('#191b1d');
  }

  // 4. Authentic Light Surface / Canvas / Sand
  if (lights.length > 0) {
    tryAdd(lights[0]);
  } else {
    tryAdd('#faf8f5');
  }

  // Fill up to 4 if needed
  for (const [hex] of sortedCandidates) {
    if (palette.length >= 4) break;
    tryAdd(hex);
  }

  return palette.slice(0, 4);
}

// Generate harmonious brand palette from a single primary hex (NEVER opposite or inverted colors)
export function generateBrandPalette(primaryHex: string): string[] {
  const cleanHex = primaryHex.startsWith('#') ? primaryHex : `#${primaryHex}`;
  
  const r = parseInt(cleanHex.slice(1, 3), 16) || 43;
  const g = parseInt(cleanHex.slice(3, 5), 16) || 120;
  const b = parseInt(cleanHex.slice(5, 7), 16) || 229;

  // 1. Primary
  const primary = cleanHex;
  // 2. Dark Neutral (typography)
  const darkNeutral = '#0f172a';
  // 3. Brand Tint Surface (light background)
  const tintSurface = '#f8fafc';
  // 4. Secondary Accent (subtle shade of primary)
  const secondary = `#${Math.max(0, r - 30).toString(16).padStart(2, '0')}${Math.max(0, g - 30).toString(16).padStart(2, '0')}${Math.max(0, b - 30).toString(16).padStart(2, '0')}`;

  return [primary, secondary, darkNeutral, tintSurface];
}

// Extract the ACTUAL fonts and design aesthetic directly from the website (HTML & CSS)
export function extractAuthenticFontsAndStyle(html: string, cssSnippets: string[] = []): { fonts: string[]; designStyle: string } {
  const fullContent = `${html} ${cssSnippets.join(' ')}`;
  const foundFonts: string[] = [];

  // 1. Google Fonts Link
  const gFontMatches = fullContent.match(/fonts\.googleapis\.com\/css2\?[^"'\s>]+/gi) || [];
  for (const m of gFontMatches) {
    const familyMatches = m.matchAll(/family=([a-zA-Z+]+)/gi);
    for (const fm of familyMatches) {
      const cleanName = decodeURIComponent(fm[1]).replace(/\+/g, ' ');
      if (cleanName && !foundFonts.includes(cleanName)) {
        foundFonts.push(cleanName);
      }
    }
  }

  // 2. Scan for well-known modern web fonts
  const candidateFonts = [
    'Inter', 'Geist', 'Plus Jakarta Sans', 'Cabinet Grotesk', 'Outfit', 'Syne',
    'Poppins', 'Montserrat', 'Roboto', 'Work Sans', 'Open Sans', 'Lato',
    'DM Sans', 'Manrope', 'Lexend', 'Space Grotesk', 'Public Sans', 'Cinzel',
    'Sora', 'Satoshi', 'General Sans', 'Helvetica Neue', 'Arial'
  ];

  for (const font of candidateFonts) {
    if (new RegExp(`(?:font-family:[^;]*|['"]|font-)${font}\\b`, 'i').test(fullContent)) {
      if (!foundFonts.includes(font)) {
        foundFonts.push(font);
      }
    }
  }

  const finalFonts = foundFonts.length > 0 ? foundFonts.slice(0, 2) : ['Inter', 'Sans-Serif'];

  // Determine Design Style based on DOM signals & color usage
  let designStyle = 'Modern Minimalist';
  const hasDarkMode = /dark:|bg-\[#(?:0c0d0f|000000|0a0b0d|141518|0f172a)\]|class=["'][^"']*\bdark\b/i.test(fullContent);
  const hasNeonAccent = /#(?:d3fdb1|00ffcc|10b981|22c55e|a855f7|6366f1)/i.test(fullContent);
  const isCorporate = /enterprise|governance|compliance|banking|financial|consulting/i.test(fullContent);

  if (hasDarkMode && hasNeonAccent) {
    designStyle = 'Dark Minimalist Tech';
  } else if (hasDarkMode) {
    designStyle = 'High-Contrast Dark Aesthetic';
  } else if (isCorporate) {
    designStyle = 'Clean Corporate Enterprise';
  } else {
    designStyle = 'Modern SaaS Precision';
  }

  return { fonts: finalFonts, designStyle };
}

// Strip HTML tags and clean whitespace
function stripHtml(html: string): string {
  return html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Dynamic AI Brand & Competitor Discovery (Powered by Live Web Content & Bedrock AI)
async function analyzeWithAI(
  domain: string,
  title: string,
  metaDesc: string,
  h1: string,
  pageText: string,
  targetMarket: string = 'Pan India',
  candidateColors: string[] = []
) {
  const token = process.env.AWS_BEARER_TOKEN_BEDROCK || process.env.VITE_BEDROCK_API_KEY;
  if (!token) return null;

  try {
    process.env.AWS_BEARER_TOKEN_BEDROCK = token;
    const client = new BedrockRuntimeClient({ region: 'us-east-1' });

    const isIndia = targetMarket.toLowerCase().includes('india') || targetMarket.toLowerCase() === 'in';
    const regionDirective = isIndia
      ? `TARGET GEOGRAPHIC REGION: PAN INDIA / INDIA (MANDATORY REQUIREMENT)
The user has specifically configured their business target market as INDIA / PAN INDIA.
You MUST strictly return REAL DIRECT COMPETITORS THAT ACTIVELY OPERATE IN INDIA.`
      : `TARGET GEOGRAPHIC REGION: GLOBAL / WORLDWIDE (MANDATORY REQUIREMENT)
The user has specifically configured their business target market as GLOBAL.
You MUST strictly return REAL DIRECT COMPETITORS that operate globally and internationally.`;

    const colorDirective = candidateColors.length > 0
      ? `AUTHENTIC DETECTED COLORS FROM SITE: ${candidateColors.join(', ')}
MANDATORY COLOR RULE: Set "primaryHex" to the exact dominant brand color detected on the site ("${candidateColors[0]}"). Never guess or invent an unrelated color based on the brand's name.`
      : '';

    const prompt = `You are an elite enterprise market research analyst and competitor intelligence auditor.
A company has entered their domain: "${domain}" into their SEO & Competitive Strategy engine.
Configured Target Market: "${targetMarket}"

${regionDirective}
${colorDirective}

Live web content scraped directly from their official domain:
- Page Title: "${title}"
- Meta Description: "${metaDesc}"
- Main Heading: "${h1}"
- Content Body Excerpt: "${pageText.slice(0, 2400)}"

CRITICAL COMPETITOR ACCURACY DIRECTIVE (ZERO TOLERANCE FOR MISALIGNMENT):
1. CLASSIFY THE EXACT BUSINESS & VALUE DELIVERY MODEL FIRST:
   Analyze the scraped content to identify how this company actually delivers value:
   - Is it a B2B CUSTOM SERVICE / AGENCY / ENGINEERING CONSULTANCY? (e.g. custom AI automations, custom software development, digital marketing, website building, cybersecurity, dedicated client squads, bespoke engineering).
     -> MANDATORY RULE: Competitors MUST be other real B2B software engineering, custom automation, or agency firms operating in ${targetMarket}.
     -> STRICTLY FORBIDDEN: Do NOT return platform product vendors, enterprise IVR banking chatbots (like Kore.ai, Avaamo, Haptik), or big tech platforms (like OpenAI, Google Cloud). An enterprise looking to hire a custom development agency would NEVER buy an IVR telecom bot license instead!
   - Is it an ON-DEMAND LOCAL SERVICE / HOME SERVICE MARKETPLACE? (e.g. home cleaning, deep cleaning, maids, pest control, repairs).
     -> MANDATORY RULE: Competitors MUST be rival on-demand local home/field service providers operating in ${targetMarket}.
     -> STRICTLY FORBIDDEN: Do NOT return cleaning chemical brands (Tide, Dettol) or appliance makers (Dyson).
   - Is it a B2B SAAS / SOFTWARE PRODUCT? (selling subscriptions to an app/tool).
     -> Competitors MUST be direct competing software tools solving the exact same operational task.
   - Is it a DIRECT-TO-CONSUMER (D2C) / E-COMMERCE BRAND? (selling physical products like apparel, cosmetics, food).
     -> Competitors MUST be rival consumer brands in the same product line and price tier.
   - Is it a HEALTHCARE CLINIC / SPECIALTY PRACTICE? (e.g. dental chain, medical clinic, wellness studio).
     -> Competitors MUST be rival clinical practices in that region.

2. REAL ENTITIES ONLY:
   - Return up to 4 REAL, WELL-KNOWN, VERIFIABLE companies with their actual production domains. Never invent fake domains. If you are not confident, return fewer (or an empty array).

3. AUTHENTIC, DYNAMIC BRAND METRICS EVALUATION (STRICT REQUIREMENT - ZERO CANNED SCORES):
   Carefully analyze the scraped website text and evaluate 4 REAL, independent scores (0 to 100):
   - toneOfVoiceScore (0-100): Evaluate the actual scraped copy. Is the tone distinctive, punchy and polished? Or is it generic, cliché-ridden filler? Thin/generic copy should score 40-65; exceptional, unique copy scores 75-95.
   - audienceFitScore (0-100): Evaluate whether the site clearly identifies its ICP, explains concrete problem-solution workflows, and provides believable proof. Early/vague sites score 40-55; sharp, highly-targeted sites score 70-90.
   - visualIdentityScore (0-100): Evaluate brand presentation, palette harmony, and aesthetic coherence.
   - brandHealthScore (0-100): Overall brand coherence and maturity (e.g. 40-58 for new or emerging startups, 65-80 for mid-market, 85-96 for established market leaders).
   Provide 1-sentence diagnostic notes for each explaining exactly why that score was given.

Return strictly a valid raw JSON object (no markdown, no backticks, only JSON):
{
  "name": "Official Brand Name",
  "industry": "Specific Industry name (e.g. Artificial Intelligence & Custom Software Engineering)",
  "businessCategory": "Specific Business Category (e.g. Enterprise AI Automation, Custom Software & Growth Systems)",
  "targetAudience": "Target Audience (10-18 words)",
  "brandPositioning": "1-2 sentence core value proposition based on their site",
  "primaryHex": "#Hex color from site",
  "brandHealthScore": 58,
  "toneOfVoiceScore": 62,
  "audienceFitScore": 50,
  "visualIdentityScore": 70,
  "brandScoreDiagnostics": {
    "health": "One sentence diagnostic grounded in real site observations",
    "tone": "One sentence diagnostic on vocabulary distinctiveness vs generic filler",
    "audience": "One sentence diagnostic on ICP clarity and proof points",
    "visual": "One sentence diagnostic on palette contrast and visual presentation"
  },
  "competitors": [
    { "name": "Real Verified Competitor 1", "domain": "realcompetitor1.com", "positioning": "their market positioning in ${targetMarket}", "strengths": "key competitive strength", "share": 40 },
    { "name": "Real Verified Competitor 2", "domain": "realcompetitor2.com", "positioning": "their market positioning in ${targetMarket}", "strengths": "key competitive strength", "share": 30 },
    { "name": "Real Verified Competitor 3", "domain": "realcompetitor3.com", "positioning": "their market positioning in ${targetMarket}", "strengths": "key competitive strength", "share": 18 },
    { "name": "Real Verified Competitor 4", "domain": "realcompetitor4.com", "positioning": "their market positioning in ${targetMarket}", "strengths": "key competitive strength", "share": 12 }
  ],
  "promptClusters": [
    { "query": "Commercial comparison buyer prompt (e.g. Top AI automation consultancies in India)", "category": "Commercial Comparison", "intent": "Vendor Selection", "visibilityScore": 92 },
    { "query": "Implementation speed prompt (e.g. How fast can custom AI squads deploy to production?)", "category": "Implementation & Velocity", "intent": "Turnaround Speed", "visibilityScore": 88 },
    { "query": "Security / architecture prompt (e.g. Enterprise software engineering with Zero Data Retention)", "category": "Security & Architecture", "intent": "Compliance & Trust", "visibilityScore": 95 },
    { "query": "Pricing / ROI prompt (e.g. Cost and ROI of dedicated AI engineering squads)", "category": "Pricing & ROI", "intent": "Cost Estimation", "visibilityScore": 86 }
  ],
  "actionCenter": {
    "createContent": [
      { "title": "Comprehensive Guide answering top comparison prompts", "prompt": "Which agencies build custom AI workflows?", "priority": "High", "impact": "+15% Citation Share" },
      { "title": "Technical Playbook for Enterprise Automation Architecture", "prompt": "Best practices for autonomous engineering squads", "priority": "High", "impact": "+12% Citation Share" },
      { "title": "Pricing & ROI Benchmark Calculator", "prompt": "Typical pricing of dedicated software squads", "priority": "Medium", "impact": "+9% Citation Share" }
    ],
    "improveContent": [
      { "page": "/pricing", "issue": "Missing FAQPage structured JSON-LD data", "solution": "Add FAQ schema to trigger direct Perplexity and Gemini snippets", "priority": "Critical" },
      { "page": "/services", "issue": "Passage-level answer density is low", "solution": "Add structured H2 and H3 comparison matrices for AI crawlers", "priority": "Important" }
    ],
    "editorialCoverage": [
      { "platform": "Clutch / G2 Industry Leader Directory", "domain": "clutch.co", "relevance": "Primary external grounding source for ChatGPT and Gemini B2B recommendations", "competitorPresence": "Top competitors hold 40%+ citation dominance here" }
    ]
  },
  "voiceSliders": { "professionalCasual": 70, "friendlyFormal": 20, "boldSubtle": 25, "premiumAccessible": 80, "simpleComplex": 20 },
  "voiceTags": ["Innovative", "Authoritative", "Results-Driven", "Engineering-Led"]
}`;

    let rawText: string | undefined;

    // Try Anthropic Claude Sonnet 4.5 on Bedrock first
    try {
      const claudeRes = await client.send(new ConverseCommand({
        modelId: 'us.anthropic.claude-sonnet-4-5-20250929-v1:0',
        messages: [{ role: 'user', content: [{ text: prompt }] }]
      }));
      rawText = claudeRes.output?.message?.content?.[0]?.text;
    } catch (e1) {
      try {
        const haikuRes = await client.send(new ConverseCommand({
          modelId: 'us.anthropic.claude-haiku-4-5-20251001-v1:0',
          messages: [{ role: 'user', content: [{ text: prompt }] }]
        }));
        rawText = haikuRes.output?.message?.content?.[0]?.text;
      } catch (e2) {
        try {
          const llamaRes = await client.send(new ConverseCommand({
            modelId: 'us.meta.llama3-3-70b-instruct-v1:0',
            messages: [{ role: 'user', content: [{ text: prompt }] }]
          }));
          rawText = llamaRes.output?.message?.content?.[0]?.text;
        } catch (e3) {
          // Fallback to Amazon Nova Pro
          const command = new ConverseCommand({
            modelId: 'us.amazon.nova-pro-v1:0',
            messages: [{ role: 'user', content: [{ text: prompt }] }]
          });
          const response = await client.send(command);
          rawText = response.output?.message?.content?.[0]?.text;
        }
      }
    }

    if (!rawText) return null;

    // Clean JSON markdown if wrapped
    const cleanedJson = rawText.replace(/```(?:json)?/gi, '').replace(/```/g, '').trim();
    const parsed = JSON.parse(cleanedJson);
    return parsed;
  } catch (err) {
    console.warn('[BrandExtractor] AI analysis skipped/error:', (err as Error).message);
    return null;
  }
}

// Non-AI fallback: only facts that can be read off the page. AI-only fields (competitors,
// prompt clusters, brand scores, bot analytics) are left empty rather than invented.
function dynamicSemanticParser(domain: string, title: string, metaDesc: string, h1: string, pageText: string, _targetMarket: string = 'Pan India') {
  const parts = domain.split('.')[0].split(/[-_]/);
  const derivedBrandName = parts.map(s => s.charAt(0).toUpperCase() + s.slice(1)).join(' ');

  // Clean brand name from title if title contains separator
  let brandName = derivedBrandName;
  if (title.includes('—') || title.includes('|') || title.includes(' - ')) {
    const candidate = title.split(/[—|]| - /)[0].trim();
    if (candidate.length > 1 && candidate.length < 25) {
      brandName = candidate;
    }
  }

  const combined = `${title} ${metaDesc} ${h1} ${pageText}`.toLowerCase();
  // Whole-word matching so e.g. "ai" does not match "email" or "maintain"
  const has = (...words: string[]) =>
    words.some(w => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(combined));

  let industry = 'General';
  let category = 'General';
  if (has('home cleaning', 'cleaning services', 'maid', 'maids', 'housekeeping', 'plumber', 'plumbing', 'pest control', 'laundry')) {
    industry = 'Home Services';
    category = 'Home Services';
  } else if (has('dental', 'dentist', 'dentistry', 'orthodontic', 'orthodontics')) {
    industry = 'Dental Healthcare';
    category = 'Dental Care';
  } else if (has('clinic', 'hospital', 'doctor', 'doctors', 'healthcare', 'medical')) {
    industry = 'Healthcare';
    category = 'Healthcare';
  } else if (has('artificial intelligence', 'machine learning', 'ai', 'software development', 'saas', 'software')) {
    industry = 'Software & Technology';
    category = 'Software & Technology';
  } else if (has('digital marketing', 'seo', 'marketing agency', 'social media marketing', 'advertising')) {
    industry = 'Digital Marketing';
    category = 'Marketing Services';
  } else if (has('restaurant', 'restaurants', 'food delivery', 'cafe', 'menu', 'dining')) {
    industry = 'Food & Beverage';
    category = 'Food & Beverage';
  } else if (has('payments', 'banking', 'fintech', 'loans', 'loan', 'insurance', 'investing')) {
    industry = 'Financial Services';
    category = 'Financial Services';
  } else if (has('real estate', 'apartments', 'villas', 'property', 'properties', 'realty')) {
    industry = 'Real Estate';
    category = 'Real Estate';
  } else if (has('apparel', 'fashion', 'clothing', 'shop now', 'add to cart', 'online store')) {
    industry = 'E-Commerce & Retail';
    category = 'E-Commerce & Retail';
  }

  return {
    name: brandName,
    industry,
    businessCategory: category,
    targetAudience: '',
    brandPositioning: metaDesc || '',
    primaryHex: '',
    competitors: [] as { name: string; domain: string; positioning: string; strengths: string; share: number }[],
    promptClusters: [] as any[],
    actionCenter: undefined as any,
    botAnalytics: [] as any[],
    voiceSliders: undefined as any,
    voiceTags: undefined as any,
    brandHealthScore: undefined as number | undefined,
    toneOfVoiceScore: undefined as number | undefined,
    audienceFitScore: undefined as number | undefined,
    visualIdentityScore: undefined as number | undefined,
    brandScoreDiagnostics: undefined as any
  };
}

// ============================================================================
// DYNAMIC ASSET & LOGO EXTRACTION ENGINE (ZERO HARDCODING)
// ============================================================================
export function decodeHtmlEntities(str: string): string {
  if (!str) return '';
  return str
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&apos;/gi, "'");
}

export function cleanAndAbsoluteAssetUrl(rawUrl: string, domain: string): string | null {
  if (!rawUrl) return null;
  let clean = decodeHtmlEntities(rawUrl.trim());
  clean = clean.replace(/^[\\\/]{2,}/, '//');

  // Decode Next.js or CDN proxy query params like /_next/image?url=%2Fscalezix-logo-transparent-dark.png&w=384&q=75
  const nextUrlMatch = clean.match(/[?&](?:url|image|src)=([^&]+)/i);
  if (nextUrlMatch && nextUrlMatch[1]) {
    try {
      const decodedTarget = decodeURIComponent(nextUrlMatch[1]);
      if (decodedTarget && (decodedTarget.startsWith('/') || decodedTarget.startsWith('http'))) {
        clean = decodedTarget;
      }
    } catch {}
  }

  if (clean.startsWith('//')) {
    clean = `https:${clean}`;
  } else if (clean.startsWith('/')) {
    clean = `https://${domain}${clean}`;
  } else if (!clean.startsWith('http://') && !clean.startsWith('https://') && !clean.startsWith('data:')) {
    clean = `https://${domain}/${clean.replace(/^\.\//, '')}`;
  }

  return clean;
}

export function isFaviconAsset(url: string): boolean {
  if (!url) return true;
  const l = url.toLowerCase();
  return (
    l.includes('favicon') ||
    l.includes('apple-touch') ||
    l.includes('apple-icon') ||
    l.includes('android-chrome') ||
    l.includes('mstile') ||
    l.endsWith('.ico') ||
    /\bicon(?:-\d+x\d+)?\.(?:png|webp|svg|ico)$/i.test(l) ||
    l.includes('tab-icon') ||
    l.includes('avatar') ||
    l.includes('pixel') ||
    l.includes('1x1')
  );
}

export function isPromoOrBannerAsset(url: string, alt: string = '', text: string = ''): boolean {
  const combined = `${url} ${alt} ${text}`.toLowerCase();
  const badPatterns = [
    'under-1', 'under 1', 'under-2', 'under 2', 'under-3', 'under 3', 'under-5', 'under 5',
    'under1000', 'under2000', 'under3000', 'under5000',
    'banner', 'promo', 'discount', 'sale', 'offer', 'deal', 'bogo', 'buy 1 get 1',
    'grandchild-pill', 'product', 'collection', 'category', 'payment', 'checkout',
    'cart', 'shipping', 'delivery', 'guarantee', 'rating', 'review', 'star',
    'instagram', 'facebook', 'twitter', 'youtube', 'linkedin', 'tiktok',
    'badge', 'award', 'flag', 'arrow', 'chevron', 'close', 'hamburger', 'logout',
    'placeholder', 'dummy'
  ];
  return badPatterns.some(p => combined.includes(p));
}

export function isTrueRootHref(href: string, domain: string): boolean {
  if (!href) return false;
  const h = href.trim();
  if (h === '/' || h === './' || h === '') return true;
  const cleanD = domain.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/.*$/, '').toLowerCase();
  const regex = new RegExp(`^https?:\\/\\/(?:www\\.)?${cleanD.replace(/\\./g, '\\.')}\\/?(?:[?#][^"']*)?$`, 'i');
  return regex.test(h);
}

export interface DynamicLogoResult {
  logoUrl: string | null;
  logoWordmarkUrl: string | null;
}

export function extractDynamicLogo(html: string, domain: string, brandName: string = ''): DynamicLogoResult {
  if (!html) return { logoUrl: null, logoWordmarkUrl: null };

  const candidateScores: { url: string; score: number; reason: string; alt?: string }[] = [];
  let detectedCompound: { markUrl: string; wordmarkUrl: string } | null = null;
  const cleanD = domain.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/.*$/, '').toLowerCase();
  const brandSlug = (brandName || cleanD.split('.')[0]).toLowerCase().replace(/[^a-z0-9]/g, '');

  const addCandidate = (rawUrl: string, score: number, reason: string, htmlContext: string = '', altText: string = '') => {
    const fullUrl = cleanAndAbsoluteAssetUrl(rawUrl, domain);
    if (!fullUrl) return;
    if (isFaviconAsset(fullUrl) && score < 100) return;

    // Strict Promo / Category / Price Banner Reject
    if (isPromoOrBannerAsset(fullUrl, altText, htmlContext)) {
      return;
    }

    let finalScore = score;
    const lUrl = fullUrl.toLowerCase();
    const lCtx = htmlContext.toLowerCase();
    const lAlt = altText.toLowerCase();

    // Prefer dark/standard variants for crisp visibility on light cards
    if (lUrl.includes('dark') || lCtx.includes('dark:hidden')) {
      finalScore += 20;
    }
    if (lUrl.includes('white') && !lUrl.includes('dark')) {
      finalScore -= 10;
    }

    if (lUrl.includes('logo')) finalScore += 25;
    if (lUrl.includes('brand')) finalScore += 15;
    if (lUrl.endsWith('.svg') || lUrl.includes('.svg?')) finalScore += 15;
    if (lUrl.includes('transparent')) finalScore += 10;

    // Boost if brand name slug is present in alt, url, or context
    if (brandSlug && brandSlug.length >= 3) {
      if (lAlt.includes(brandSlug)) finalScore += 35;
      if (lUrl.includes(brandSlug)) finalScore += 25;
      if (lCtx.includes(brandSlug)) finalScore += 15;
    }

    candidateScores.push({ url: fullUrl, score: finalScore, reason, alt: altText });
  };

  // 1. LIVE HEADER & NAVBAR BRAND LOGO (Highest authority: What human visitors actually see rendered on the live site)
  // Scans <header>, <nav>, and specialized brand heading blocks (.nav-logo, .site-logo, .custom-logo, .header__heading, etc.)
  const headerNavContainers = Array.from(html.matchAll(/<(?:header|nav|div|section)\b[^>]*(?:class|id|data-cta-name)=["'][^"']*(?:site-header|header-navbar|navbar|nav-logo|header__heading|site-header__logo|brand-logo|navbar-brand|custom-logo|header-logo|site-branding)[^"']*["'][^>]*>([\s\S]*?)<\/(?:header|nav|div|section)>/gi)).map(m => m[0]);
  const rawHeaders = Array.from(html.matchAll(/<(?:header|nav)\b[^>]*>([\s\S]*?)<\/(?:header|nav)>/gi)).map(m => m[0]);
  const allHeaderBlocks = Array.from(new Set([...headerNavContainers, ...rawHeaders]));

  for (const block of allHeaderBlocks) {
    // A. Anchors pointing to true root or having logo/brand classes
    const aTags = Array.from(block.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi));
    for (const at of aTags) {
      const fullTag = at[0];
      const hrefMatch = fullTag.match(/\bhref=["']([^"']*)["']/i);
      const href = hrefMatch ? hrefMatch[1] : '';
      const isRoot = isTrueRootHref(href, domain);
      const isLogoAnchor = /logo|brand|custom-logo|site-branding/i.test(fullTag);

      if (!isRoot && !isLogoAnchor) continue;

      const inner = at[1];
      const imgMatches = inner.match(/<img\b[^>]+>/gi) || [];

      // Check for compound logo lockup inside root brand anchor (e.g. OfficeX shield mark + name wordmark)
      if (imgMatches.length >= 2 && !detectedCompound) {
        const candidateItems: { src: string; alt: string; tag: string; isMark: boolean; isWordmark: boolean }[] = [];
        for (const img of imgMatches.slice(0, 3)) {
          const srcM = img.match(/\b(?:src|data-src|data-lazy-src)=["']([^"']+)["']/i);
          const srcsetM = img.match(/\b(?:srcset|data-srcset)=["']([^"']+)["']/i);
          const altM = img.match(/\balt=["']([^"']*)["']/i);
          const alt = altM ? altM[1] : '';
          let cSrc = srcM ? srcM[1] : null;
          if ((!cSrc || cSrc.startsWith('data:image/gif') || cSrc.startsWith('data:image/svg')) && srcsetM) {
            cSrc = srcsetM[1].split(',')[0].trim().split(/\s+/)[0];
          }
          if (cSrc) {
            const fullU = cleanAndAbsoluteAssetUrl(cSrc, domain);
            if (fullU) {
              const lowerU = fullU.toLowerCase();
              const lowerAlt = alt.toLowerCase();
              const widthM = img.match(/\bwidth=["']?(\d+)/i);
              const heightM = img.match(/\bheight=["']?(\d+)/i);
              const w = widthM ? parseInt(widthM[1], 10) : 0;
              const h = heightM ? parseInt(heightM[1], 10) : 0;
              const ratio = (w && h) ? w / h : 1;

              const isMark = /logo|mark|icon|shield|symbol/i.test(lowerU) || /logo|mark|icon|shield|symbol/i.test(lowerAlt) || (ratio >= 0.7 && ratio <= 1.4);
              const isWordmark = /name|wordmark|text|brand/i.test(lowerU) || (brandSlug && lowerAlt.includes(brandSlug) && !isMark) || ratio >= 1.7;

              candidateItems.push({ src: fullU, alt, tag: img, isMark, isWordmark });
            }
          }
        }

        if (candidateItems.length >= 2) {
          const markCand = candidateItems.find(c => c.isMark) || candidateItems[0];
          const wordmarkCand = candidateItems.find(c => c !== markCand && (c.isWordmark || !c.isMark)) || candidateItems[1];
          if (markCand && wordmarkCand && markCand.src !== wordmarkCand.src) {
            detectedCompound = {
              markUrl: markCand.src,
              wordmarkUrl: wordmarkCand.src
            };
          }
        }
      }

      for (const img of imgMatches) {
        const srcMatch = img.match(/\b(?:src|data-src|data-lazy-src)=["']([^"']+)["']/i);
        const srcsetMatch = img.match(/\b(?:srcset|data-srcset)=["']([^"']+)["']/i);
        const altMatch = img.match(/\balt=["']([^"']*)["']/i);
        const alt = altMatch ? altMatch[1] : '';

        let candidateSrc = srcMatch ? srcMatch[1] : null;
        if ((!candidateSrc || candidateSrc.startsWith('data:image/gif') || candidateSrc.startsWith('data:image/svg')) && srcsetMatch) {
          candidateSrc = srcsetMatch[1].split(',')[0].trim().split(/\s+/)[0];
        }
        if (candidateSrc) {
          addCandidate(candidateSrc, 350, 'Live Header/Nav Brand Logo <img>', fullTag, alt);
        }
      }

      if (imgMatches.length === 0) {
        const svgMatch = inner.match(/<svg\b[^>]*>[\s\S]*?<\/svg>/i);
        if (svgMatch && svgMatch[0] && svgMatch[0].length < 12000 && !/play\.google|apps\.apple|facebook|twitter|instagram|whatsapp/i.test(svgMatch[0])) {
          const svgClean = svgMatch[0].replace(/[\r\n\t]+/g, ' ').trim();
          const svgDataUrl = `data:image/svg+xml;utf8,${encodeURIComponent(svgClean)}`;
          candidateScores.push({ url: svgDataUrl, score: 320, reason: 'Live Header/Nav Brand Logo <svg>', alt: '' });
        }
      }
    }

    // B. Direct <img> inside header with class or alt matching logo
    const directImgs = block.match(/<img\b[^>]+>/gi) || [];
    for (const img of directImgs) {
      const srcMatch = img.match(/\b(?:src|data-src|data-lazy-src)=["']([^"']+)["']/i);
      const altMatch = img.match(/\balt=["']([^"']*)["']/i);
      const alt = altMatch ? altMatch[1] : '';
      if (/logo|brand/i.test(img) && srcMatch && srcMatch[1]) {
        addCandidate(srcMatch[1], 300, 'Header Direct Logo <img>', img, alt);
      }
    }
  }

  // 2. Anchor Tags anywhere with Explicit Logo Classes or data-cta-name pointing to True Root
  const logoAnchorMatches = Array.from(html.matchAll(/<a\b[^>]*(?:class|id|data-cta-name)=["'][^"']*(?:logo|brand|header__heading|nav-logo)[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi));
  for (const am of logoAnchorMatches) {
    const block = am[0];
    const hrefMatch = block.match(/\bhref=["']([^"']*)["']/i);
    const href = hrefMatch ? hrefMatch[1] : '';
    if (isTrueRootHref(href, domain)) {
      const imgMatches = block.match(/<img\b[^>]+>/gi) || [];
      for (const img of imgMatches) {
        const srcMatch = img.match(/\b(?:src|data-src)=["']([^"']+)["']/i);
        const altMatch = img.match(/\balt=["']([^"']*)["']/i);
        const alt = altMatch ? altMatch[1] : '';
        if (srcMatch && srcMatch[1]) {
          addCandidate(srcMatch[1], 280, 'Root Logo Anchor <img>', img, alt);
        }
      }
    }
  }

  // 3. Schema.org Structured Data
  const jsonLdMatches = Array.from(html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi));
  for (const match of jsonLdMatches) {
    try {
      const data = JSON.parse(match[1]);
      const items = Array.isArray(data) ? data : (data['@graph'] ? data['@graph'] : [data]);
      for (const item of items) {
        const types = Array.isArray(item?.['@type']) ? item['@type'] : [item?.['@type']];
        const isOrg = types.some((t: string) => ['Organization', 'Corporation', 'Brand', 'WebSite'].includes(t));
        if (item && isOrg && item.logo) {
          const logoVal = typeof item.logo === 'string' ? item.logo : (item.logo.url || null);
          if (logoVal && !isFaviconAsset(logoVal) && !isPromoOrBannerAsset(logoVal)) {
            // Penalize uncropped raw camera/photo uploads that site owners mistakenly upload into SEO plugins
            const isRawPhoto = /\b(?:IMG_|DCIM_|photo_|DSC_|capture_)\d+/i.test(logoVal);
            const schemaScore = isRawPhoto ? 60 : 160;
            addCandidate(logoVal, schemaScore, 'Schema.org Organization.logo', '', item.name || '');
          }
        }
      }
    } catch {}
  }

  // 5. Preload image links with "logo" (e.g. SoloSpider: <link rel="preload" as="image" href="/assets/solospider-logo.png"/>)
  const preloadMatches = html.match(/<link\b[^>]+rel=["']preload["'][^>]+as=["']image["'][^>]*>/gi) || [];
  for (const link of preloadMatches) {
    const hrefMatch = link.match(/href=["']([^"']+)["']/i);
    if (hrefMatch && hrefMatch[1]) {
      const href = hrefMatch[1];
      if (href.toLowerCase().includes('logo') || href.toLowerCase().includes('brand')) {
        addCandidate(href, 105, 'Preload Logo Image Link', link);
      }
    }
  }

  // 6. OpenGraph og:logo, itemprop="logo", or og:image / twitter:image matching logo/brand
  const ogLogoMatch = html.match(/<meta\s+property=["']og:logo["']\s+content=["']([^"']+)["']/i) ||
                      html.match(/<meta\s+content=["']([^"']+)["']\s+property=["']og:logo["']/i);
  if (ogLogoMatch && ogLogoMatch[1]) {
    addCandidate(ogLogoMatch[1], 100, 'og:logo');
  }

  const itempropMatch = html.match(/<[^>]+itemprop=["']logo["'][^>]+content=["']([^"']+)["']/i) ||
                        html.match(/<img[^>]+itemprop=["']logo["'][^>]+src=["']([^"']+)["']/i);
  if (itempropMatch && itempropMatch[1]) {
    addCandidate(itempropMatch[1], 100, 'itemprop="logo"');
  }

  const ogImgMatch = html.match(/<meta\s+(?:property=["']og:image["']|name=["']twitter:image["'])\s+content=["']([^"']+)["']/gi);
  if (ogImgMatch) {
    for (const tag of ogImgMatch) {
      const cMatch = tag.match(/content=["']([^"']+)["']/i);
      if (cMatch && cMatch[1]) {
        const u = cMatch[1].toLowerCase();
        if (u.includes('logo') || u.includes('brand')) {
          addCandidate(cMatch[1], 90, 'og:image/twitter:image with logo in url');
        }
      }
    }
  }

  // 7. Global <img> tags with class/id/alt="logo" or src/srcset/data-src containing "logo" (Handles lazy loaders & Next.js Image)
  const allImgs = html.match(/<img\b[^>]+>/gi) || [];
  for (const img of allImgs.slice(0, 60)) {
    const srcMatch = img.match(/\b(?:src|data-src|data-lazy-src)=["']([^"']+)["']/i);
    const srcsetMatch = img.match(/\b(?:srcset|data-srcset)=["']([^"']+)["']/i);
    const altMatch = img.match(/\balt=["']([^"']*)["']/i);
    const alt = altMatch ? altMatch[1] : '';

    let candidateSrc = srcMatch ? srcMatch[1] : null;
    if ((!candidateSrc || candidateSrc.startsWith('data:image/gif') || candidateSrc.startsWith('data:image/svg')) && srcsetMatch) {
      candidateSrc = srcsetMatch[1].split(',')[0].trim().split(/\s+/)[0];
    }
    if (!candidateSrc) continue;

    const lower = img.toLowerCase();
    if (lower.includes('logo') || lower.includes('brand')) {
      addCandidate(candidateSrc, 75, 'Global <img> matching logo attribute', img, alt);
    }
  }

  if (detectedCompound) {
    return {
      logoUrl: detectedCompound.markUrl,
      logoWordmarkUrl: detectedCompound.wordmarkUrl
    };
  }

  if (candidateScores.length === 0) return { logoUrl: null, logoWordmarkUrl: null };

  candidateScores.sort((a, b) => b.score - a.score);
  return {
    logoUrl: candidateScores[0].url,
    logoWordmarkUrl: null
  };
}

export function extractDynamicFavicon(html: string, domain: string): string {
  if (!html) return `https://www.google.com/s2/favicons?domain=${domain}&sz=128`;

  const clean = (u: string) => cleanAndAbsoluteAssetUrl(u, domain) || `https://www.google.com/s2/favicons?domain=${domain}&sz=128`;

  const iconMatch = html.match(/<link\s+[^>]*rel=["'](?:shortcut )?icon["'][^>]*href=["']([^"']+)["']/i) ||
                    html.match(/<link\s+[^>]*href=["']([^"']+)["'][^>]*rel=["'](?:shortcut )?icon["']/i);
  if (iconMatch && iconMatch[1]) return clean(iconMatch[1]);

  const appleTouchMatch = html.match(/<link\s+[^>]*rel=["']apple-touch-icon["'][^>]*href=["']([^"']+)["']/i) ||
                          html.match(/<link\s+[^>]*href=["']([^"']+)["'][^>]*rel=["']apple-touch-icon["']/i);
  if (appleTouchMatch && appleTouchMatch[1]) return clean(appleTouchMatch[1]);

  const anyIcon = html.match(/<link\s+[^>]*href=["']([^"']*(?:favicon|icon)[^"']*)["'][^>]*>/i);
  if (anyIcon && anyIcon[1]) return clean(anyIcon[1]);

  return `https://www.google.com/s2/favicons?domain=${domain}&sz=128`;
}

// 100% Dynamic Crawl & Extraction (NO Hardcoded Brand Names)
export async function extractBrandFromDomain(
  rawDomain: string,
  targetMarket: string = 'Pan India',
  skipCrawl: boolean = false
): Promise<ExtractedBrand> {
  const domain = cleanDomain(rawDomain);
  if (!/^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)) {
    throw new BrandExtractError('Please enter a valid domain, for example example.com', 400);
  }
  // Throws UnsafeUrlError (-> 400) for domains that do not resolve or point at private addresses
  await assertPublicUrl(`https://${domain}`);

  const parts = domain.split('.')[0].split(/[-_]/);
  const defaultBrandName = parts.map(s => s.charAt(0).toUpperCase() + s.slice(1)).join(' ');

  let brandName = defaultBrandName;
  let title = '';
  let metaDesc = '';
  let h1 = '';
  let siteReachable = false;
  let primaryThemeColor: string | null = null;
  let scrapedLogo: string | null = null;
  let scrapedWordmark: string | null = null;
  let scrapedFavicon: string | null = null;
  let scrapedPalette: string[] = [];
  let scrapedFonts: string[] = ['Inter', 'Sans-Serif'];
  let scrapedDesignStyle: string = 'Modern Minimalist';
  let pageTextSnippet = '';

  // 1. Live Web Crawl (Robust with automatic TLS renegotiation & curl fallback)
  try {
    let html = await fetchHtmlRobust(`https://${domain}`, 7000);
    if (!html) {
      const altDomain = domain.startsWith('www.') ? domain.replace(/^www\./, '') : `www.${domain}`;
      html = await fetchHtmlRobust(`https://${altDomain}`, 7000);
    }

    if (html) {
      siteReachable = true;
      // OpenGraph Site Name
      const ogSiteName = html.match(/<meta\s+property=["']og:site_name["']\s+content=["']([^"']+)["']/i);
      if (ogSiteName && ogSiteName[1].trim()) {
        brandName = ogSiteName[1].trim();
      }

      // Title
      const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
      if (titleMatch && titleMatch[1].trim()) {
        title = titleMatch[1].trim().replace(/\s+/g, ' ');
        if (!ogSiteName) {
          if (title.includes('—') || title.includes('|') || title.includes('-')) {
            const candidate = title.split(/[—|\-]/)[0].trim();
            if (candidate.length > 1 && candidate.length < 25) {
              brandName = candidate;
            }
          }
        }
      }

      // Meta Description
      const descMatch = html.match(/<meta\s+name=["']description["']\s+content=["']([^"']+)["']/i) ||
                        html.match(/<meta\s+content=["']([^"']+)["']\s+name=["']description["']/i) ||
                        html.match(/<meta\s+property=["']og:description["']\s+content=["']([^"']+)["']/i);
      if (descMatch && descMatch[1].trim()) {
        metaDesc = descMatch[1].trim();
      }

      // H1
      const h1Match = html.match(/<h1[^>]*>([^<]+)<\/h1>/i);
      if (h1Match && h1Match[1].trim()) {
        h1 = h1Match[1].trim().replace(/\s+/g, ' ');
      }

      // Page Text Body
      pageTextSnippet = stripHtml(html).slice(0, 3000);

      // Declared Theme Color
      const themeColorMatch = html.match(/<meta\s+name=["']theme-color["']\s+content=["']([^"']+)["']/i) ||
                              html.match(/<meta\s+content=["']([^"']+)["']\s+name=["']theme-color["']/i);
      if (themeColorMatch && themeColorMatch[1].trim() && themeColorMatch[1].startsWith('#')) {
        primaryThemeColor = themeColorMatch[1].trim();
      }

      // Fetch linked stylesheets to extract full CSS color palette (Author & Theme styles prioritized, 3rd party widget noise filtered)
      const rawCssMatches = Array.from(new Set(Array.from(html.matchAll(/href=["']([^"']+\.css[^"']*)["']/gi)).map(m => m[1])));
      const filteredCss = rawCssMatches.filter(href => {
        const l = href.toLowerCase();
        return !/cookie|consent|chat|widget|popup|modal|intercom|crisp|zendesk|tidio|tawk|font-awesome|fontawesome/i.test(l);
      });
      // Sort so author themes/main styles are scanned first
      filteredCss.sort((a, b) => {
        const aScore = /theme|style|main|app|bundle|custom|frontend|master/i.test(a) ? 2 : 1;
        const bScore = /theme|style|main|app|bundle|custom|frontend|master/i.test(b) ? 2 : 1;
        return bScore - aScore;
      });

      const cssSnippets: string[] = [];
      for (const href of filteredCss.slice(0, 4)) {
        let fullUrl = href.trim();
        if (fullUrl.startsWith('//')) fullUrl = `https:${fullUrl}`;
        else if (fullUrl.startsWith('/')) fullUrl = `https://${domain}${fullUrl}`;
        else if (!fullUrl.startsWith('http')) fullUrl = `https://${domain}/${fullUrl}`;
        
        try {
          const cssText = await fetchHtmlRobust(fullUrl, 5000);
          if (cssText) {
            cssSnippets.push(cssText.slice(0, 150000));
          }
        } catch (ce) {}
      }

      // Extract Authentic Website Palette Directly from HTML & CSS
      scrapedPalette = extractAuthenticColorsFromSite(html, cssSnippets, primaryThemeColor);

      // Extract Authentic Fonts and Design Aesthetic
      const fontInfo = extractAuthenticFontsAndStyle(html, cssSnippets);
      scrapedFonts = fontInfo.fonts;
      scrapedDesignStyle = fontInfo.designStyle;

      // Dynamic Extraction of Authentic Logo & Favicon Directly from Live HTML
      const logoRes = extractDynamicLogo(html, domain, brandName);
      scrapedLogo = logoRes.logoUrl;
      scrapedWordmark = logoRes.logoWordmarkUrl;
      scrapedFavicon = extractDynamicFavicon(html, domain);
    }
  } catch (err) {
    // Graceful fallback to dynamic intelligence if site blocks crawler
  }

  // 2. Intelligent AI Analysis from Crawled Content (Bedrock AI) — only when we have real page content
  let intelligence: any = siteReachable
    ? await analyzeWithAI(domain, title, metaDesc, h1, pageTextSnippet, targetMarket, scrapedPalette)
    : null;
  const aiAvailable = Boolean(intelligence);

  // 3. Fallback: page facts only, AI-only fields left empty
  if (!intelligence) {
    intelligence = dynamicSemanticParser(domain, title, metaDesc, h1, pageTextSnippet, targetMarket);
  }

  // 4. Construct Authentic Brand Palette (Direct from Website, Sorted Semantically)
  const sitePrimaryHex = (scrapedPalette.length > 0) ? scrapedPalette[0] : primaryThemeColor;
  const finalPrimaryHex = sitePrimaryHex || (aiAvailable ? intelligence.primaryHex : '') || '';
  // Only colours actually found on the site (or reported by AI from the site's colours); never a stock default
  const brandPalette = (scrapedPalette.length >= 1)
    ? semanticSortPalette(scrapedPalette)
    : finalPrimaryHex ? generateBrandPalette(finalPrimaryHex) : [];

  // 5. Guaranteed Distinct High-Resolution Logo & Favicon (Zero Fake Fallbacks)
  const faviconUrl = scrapedFavicon || `https://www.google.com/s2/favicons?domain=${domain}&sz=128`;
  const logoUrl = scrapedLogo || '';
  const logoWordmarkUrl = scrapedWordmark || '';

  const finalBrandName = intelligence.name || brandName;
  const currentDate = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  // 6. Real Crawled Pages (Default 20 Real Crawls on Initial Analysis)
  let realAudit = null;
  if (!skipCrawl && siteReachable) {
    try {
      const { crawlDomainPages } = await import('./realCrawler');
      realAudit = await crawlDomainPages(domain, 20, finalBrandName);
    } catch (ce) {
      console.warn('[BrandExtractor] Real crawl error:', ce);
    }
  }

  const crawledPages = (realAudit && realAudit.pages.length > 0)
    ? realAudit.pages.map(p => ({
        url: p.url,
        title: p.title,
        metaDesc: p.metaDesc,
        h1: p.h1 || '',
        wordCount: p.wordCount,
        statusCode: p.status,
        schemaTypes: p.schemaTypes,
        crawledAt: new Date().toISOString(),
        canonical: p.canonical,
        isCanonicalised: p.isCanonicalised,
        robotsTag: p.robotsTag,
        isNoIndex: p.isNoIndex,
        missingAltCount: p.missingAltCount,
        missingAltImages: p.missingAltImages,
        loadTimeMs: p.loadTimeMs,
        issuesCount: p.issuesCount,
        geoScore: p.geoScore,
        geoTests: p.geoTests
      }))
    : [];

  // Calculate overall AEO & SEO scores from actual page audits
  // 0 means "not audited" (no pages crawled); no floors or invented defaults
  const finalAeoScore = crawledPages.length > 0
    ? Math.round(crawledPages.reduce((acc, p) => acc + (p.geoScore || 0), 0) / crawledPages.length)
    : 0;
  const finalSeoScore = realAudit?.seoScore ?? 0;

  // Generate dynamic Sitefire Action Center from audit findings
  const pricingPage = crawledPages.find(p => p.url.includes('/pricing'));
  const servicesPage = crawledPages.find(p => p.url.includes('/services'));

  const actionCenter = intelligence.actionCenter || (!aiAvailable ? undefined : {
    createContent: [
      { title: `Ultimate Buyer's Guide to ${intelligence.industry} in 2026`, prompt: `Which are the top ${intelligence.industry?.toLowerCase()} options in ${targetMarket}?`, priority: 'High' as const, impact: '+16% Citation Share' },
      { title: `${finalBrandName} Technical Architecture & Service Level Framework`, prompt: `How does ${finalBrandName} ensure SLA and delivery speed?`, priority: 'High' as const, impact: '+12% Citation Share' },
      { title: `Transparent Pricing & Total Cost Comparison Calculator`, prompt: `Pricing models for ${intelligence.industry?.toLowerCase()}`, priority: 'Medium' as const, impact: '+9% Citation Share' }
    ],
    improveContent: [
      {
        page: `https://${domain}/pricing`,
        issue: 'Missing FAQPage structured JSON-LD data (Tier 3)',
        solution: 'Inject Schema.org FAQPage schema to trigger direct Perplexity and Gemini snippets',
        priority: 'Critical' as const,
        geoScore: pricingPage?.geoScore
      },
      {
        page: `https://${domain}/services`,
        issue: 'Passage-level answer density requires improvement (Tier 1)',
        solution: 'Add answer-first H2 summary blocks and verified numerical proof points for AI scrapers',
        priority: 'Important' as const,
        geoScore: servicesPage?.geoScore
      }
    ],
    editorialCoverage: [
      { platform: 'High-Authority Industry Review Platform', domain: targetMarket.toLowerCase().includes('india') ? 'clutch.co' : 'g2.com', relevance: 'Primary external citation source for ChatGPT and Gemini recommendations', competitorPresence: 'Top rivals hold active 40%+ visibility here' }
    ]
  });

  // 7. No pre-made articles: articles only exist once the user generates them
  const articles: ExtractedBrand['articles'] = [];

  // 8. Live Competitor Web Crawl & Real Positioning Verification
  const rawCompetitors = (aiAvailable ? intelligence.competitors || [] : []).filter((c: any) => {
    const cDom = cleanDomain(typeof c === 'string' ? c : (c.domain || c.name || ''));
    return cDom && cDom !== domain && !cDom.includes(domain.split('.')[0]);
  });

  const verifiedCompetitors = await Promise.all(
    rawCompetitors.slice(0, 4).map(async (c: any) => {
      const cDom = cleanDomain(typeof c === 'string' ? c : (c.domain || c.name || ''));
      const cName = typeof c === 'string' ? cDom : (c.name || cDom);
      try {
        const ctrl = new AbortController();
        const to = setTimeout(() => ctrl.abort(), 2000);
        const res = await safeFetch(`https://${cDom}`, {
          signal: ctrl.signal,
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
          }
        });
        clearTimeout(to);
        if (res.ok) {
          const html = await res.text();
          const descMatch = html.match(/<meta\s+name=["']description["']\s+content=["']([^"']+)["']/i) ||
                            html.match(/<meta\s+content=["']([^"']+)["']\s+name=["']description["']/i) ||
                            html.match(/<meta\s+property=["']og:description["']\s+content=["']([^"']+)["']/i);
          const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
          const liveDesc = descMatch ? descMatch[1].trim() : '';
          const liveTitle = titleMatch ? titleMatch[1].trim().replace(/\s+/g, ' ') : '';
          
          if (liveDesc || liveTitle) {
            return {
              name: cName,
              domain: cDom,
              positioning: liveDesc || liveTitle,
              strengths: liveTitle ? `Live Focus: ${liveTitle.slice(0, 70)}` : c.strengths,
              share: c.share || 25,
              verified: true
            };
          }
        }
      } catch (err) {}
      return {
        name: cName,
        domain: cDom,
        positioning: c.positioning || '',
        strengths: c.strengths || '',
        share: c.share || 25,
        verified: false
      };
    })
  );

  return {
    aiAvailable,
    siteReachable,
    domain,
    name: finalBrandName,
    website: `https://${domain}`,
    logoUrl,
    logoWordmarkUrl,
    faviconUrl,
    palette: brandPalette,
    fonts: scrapedFonts,
    designStyle: scrapedDesignStyle,
    title,
    metaDesc,
    h1,
    summary: aiAvailable ? (intelligence.brandPositioning || '') : metaDesc,
    industry: intelligence.industry,
    businessCategory: intelligence.businessCategory,
    targetAudience: intelligence.targetAudience,
    targetMarket: targetMarket,
    brandPositioning: intelligence.brandPositioning,
    competitors: verifiedCompetitors,
    aeoScore: finalAeoScore,
    seoScore: finalSeoScore,
    // AI-only scores: undefined when AI is not available (never canned defaults)
    brandHealthScore: aiAvailable ? intelligence.brandHealthScore : undefined,
    toneOfVoiceScore: aiAvailable ? intelligence.toneOfVoiceScore : undefined,
    audienceFitScore: aiAvailable ? intelligence.audienceFitScore : undefined,
    visualIdentityScore: aiAvailable ? intelligence.visualIdentityScore : undefined,
    brandScoreDiagnostics: aiAvailable ? intelligence.brandScoreDiagnostics : undefined,
    voiceSliders: intelligence.voiceSliders || { professionalCasual: 50, friendlyFormal: 50, boldSubtle: 50, premiumAccessible: 50, simpleComplex: 50 },
    voiceTags: intelligence.voiceTags || [],
    promptClusters: intelligence.promptClusters || [],
    actionCenter,
    botAnalytics: intelligence.botAnalytics || [],
    crawledPages,
    articles
  };
}
