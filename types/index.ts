// IDs are stored on user accounts and payment records, so they stay stable even though
// the plans are sold as Starter / Growth / Scale.
export type PlanTier = 'seed' | 'grow' | 'scale';

export interface PlanLimits {
  name: string;
  /** INR per month, billed monthly on a 6-month plan */
  priceMonthly: number;
  /** Humanized articles over the 6-month plan */
  articles: number;
  /** AI-generated images over the 6-month plan */
  images: number;
  articleFocus: string;
  engines: number;
  engineNames: string;
  promptsPerMonth: number;
  citedDomainContent: boolean;
  websiteAudit: 'One-time' | 'Monthly' | null;
  /** Backlink outreach over the 6-month plan (not built yet: show with BACKLINK_OUTREACH_LABEL) */
  backlinks: number;
  reporting: string;
}

export const PLAN_MONTHS = 6;

/** Backlink outreach is not live in the dashboard yet; show this wherever plan backlinks are listed. */
export const BACKLINK_OUTREACH_LABEL = 'Coming soon';

export const PLAN_CONFIG: Record<PlanTier, PlanLimits> = {
  seed: {
    name: 'Starter',
    priceMonthly: 10000,
    articles: 20,
    images: 5,
    articleFocus: 'AEO only',
    engines: 3,
    engineNames: 'ChatGPT, Gemini, Perplexity',
    promptsPerMonth: 50,
    citedDomainContent: false,
    websiteAudit: null,
    backlinks: 10,
    reporting: 'Monthly'
  },
  grow: {
    name: 'Growth',
    priceMonthly: 20000,
    articles: 45,
    images: 20,
    articleFocus: 'AEO + SEO',
    engines: 3,
    engineNames: 'ChatGPT, Gemini, Perplexity',
    promptsPerMonth: 75,
    citedDomainContent: true,
    websiteAudit: 'One-time',
    backlinks: 20,
    reporting: 'Monthly'
  },
  scale: {
    name: 'Scale',
    priceMonthly: 40000,
    articles: 100,
    images: 50,
    articleFocus: 'AEO + SEO',
    engines: 5,
    engineNames: '+ Claude & Grok',
    promptsPerMonth: 200,
    citedDomainContent: true,
    websiteAudit: 'Monthly',
    backlinks: 40,
    reporting: 'Weekly'
  }
};

export const formatINR = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;

/** Plan for a stored user; unknown or missing plan IDs resolve to Scale, as the dashboard always has. */
export const getPlan = (plan?: string): PlanLimits =>
  PLAN_CONFIG[(plan || '').toLowerCase() as PlanTier] || PLAN_CONFIG.scale;

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  phone?: string;
  role: 'owner' | 'member' | 'admin';
  plan: PlanTier;
  paid: boolean;
  domain?: string;
  createdAt: string;
}

export interface CrawledPage {
  url: string;
  title: string;
  metaDesc: string;
  h1: string;
  wordCount: number;
  statusCode: number;
  schemaTypes?: string[];
  crawledAt: string;
}

export interface Article {
  id: string;
  title: string;
  keyword: string;
  country: string;
  wordCount: number;
  status: 'Published' | 'Draft' | 'Queued';
  date: string;
  engines: string[];
  content: string;
}

export interface MediaAsset {
  id: string;
  prompt: string;
  url: string;
  ratio: '1:1' | '16:9' | '9:16';
  date: string;
  headline?: string;
  subheadline?: string;
  caption?: string;
  hashtags?: string[];
  cta?: string;
  badge?: string;
  postType?: 'instagram_post' | 'banner' | 'visual';
}

export interface ProjectWorkspace {
  id: string;
  name: string;
  domain: string;
  website: string;
  industry: string;
  businessCategory: string;
  targetAudience: string;
  summary: string;
  logoUrl?: string;
  faviconUrl?: string;
  palette: string[];
  competitors: string[];
  gscConnected: boolean;
  aeoScore: number;
  seoScore: number;
  crawledPages: CrawledPage[];
  articles: Article[];
  mediaAssets: MediaAsset[];
  voiceSliders: {
    professionalCasual: number;
    friendlyFormal: number;
    boldSubtle: number;
    premiumAccessible: number;
    simpleComplex: number;
  };
  voiceTags: string[];
}

