import { randomBytes } from 'crypto';
import fs from 'fs';
import path from 'path';
import { getSupabaseAdmin, hasSupabaseAdmin } from '@/lib/supabase';

/**
 * Self-healing SEO rules served to heal.js on customer sites.
 *
 * Rules belong to an account, not just a domain: each (domain, account) row has a random
 * site key, and heal.js must send that key (data-key on the script tag). Signing up and
 * typing someone else's domain therefore cannot change what their site shows.
 */

export interface PageRule {
  metaDesc?: string;
  title?: string;
  defaultAlt?: string;
  canonical?: string;
  h1?: string;
  robotsTag?: string;
  schema?: Record<string, unknown>;
  redirect?: string;
}

export interface HealRules {
  domain: string;
  brandName: string;
  updatedAt: string;
  pages: Record<string, PageRule>;
  redirects: Record<string, { destination: string; status: 301; permanent: true }>;
}

interface Row {
  domain: string;
  owner_email: string;
  site_key: string;
  rules: HealRules;
}

const TABLE = 'heal_rules';
const DEV_FILE = path.join(process.cwd(), 'data', 'heal-rules-store.json');
const LEGACY_DIR = path.join(process.cwd(), 'data', 'heal-rules');

const MAX_TEXT = 320;
const MAX_ROUTES = 500;
const MAX_SCHEMA_BYTES = 20_000;

const text = (v: unknown, max = MAX_TEXT) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max) : '');

/** Only site-relative paths like "/new-page" (no "//host", no schemes). */
export function safeRelativePath(v: unknown): string {
  const s = text(v, 500);
  if (!s.startsWith('/') || s.startsWith('//') || s.includes('\\')) return '';
  try {
    const u = new URL(s, 'https://example.invalid');
    if (u.origin !== 'https://example.invalid') return '';
    return u.pathname + u.search + u.hash;
  } catch {
    return '';
  }
}

/** Normalizes a route key to "/path" with no trailing slash. Rejects wildcards and full URLs. */
export function routeKey(v: unknown, domain: string): string {
  let s = typeof v === 'string' ? v.trim() : '';
  if (!s) return '/';
  try {
    const u = new URL(s, `https://${domain}`);
    if (u.hostname.replace(/^www\./, '') !== domain) return '';
    s = u.pathname;
  } catch {
    return '';
  }
  return s.replace(/\/$/, '') || '/';
}

export function sanitizePageRule(input: any, domain: string): PageRule {
  const out: PageRule = {};
  if (!input || typeof input !== 'object') return out;
  if (text(input.metaDesc)) out.metaDesc = text(input.metaDesc);
  if (text(input.title, 120)) out.title = text(input.title, 120);
  if (text(input.defaultAlt, 200)) out.defaultAlt = text(input.defaultAlt, 200);
  if (text(input.h1, 200)) out.h1 = text(input.h1, 200);
  if (input.robotsTag) out.robotsTag = 'index, follow'; // the only directive heal.js applies
  if (input.canonical) {
    try {
      const u = new URL(text(input.canonical, 500));
      if (u.protocol === 'https:' && u.hostname.replace(/^www\./, '') === domain) out.canonical = u.toString();
    } catch {}
  }
  const redirect = safeRelativePath(input.redirect);
  if (redirect) out.redirect = redirect;
  if (input.schema && typeof input.schema === 'object' && !Array.isArray(input.schema)) {
    const json = JSON.stringify(input.schema);
    if (json.length <= MAX_SCHEMA_BYTES) out.schema = JSON.parse(json);
  }
  return out;
}

export function emptyRules(domain: string, brandName = ''): HealRules {
  return { domain, brandName: text(brandName, 80), updatedAt: new Date().toISOString(), pages: {}, redirects: {} };
}

/** Drops anything heal.js should never apply (bad routes, off-site redirects, oversized values). */
export function sanitizeRules(rules: any, domain: string): HealRules {
  const clean = emptyRules(domain, rules?.brandName);
  const pages = rules?.pages && typeof rules.pages === 'object' ? rules.pages : {};
  for (const [route, rule] of Object.entries(pages).slice(0, MAX_ROUTES)) {
    const key = routeKey(route, domain);
    if (!key) continue;
    const r = sanitizePageRule(rule, domain);
    if (Object.keys(r).length) clean.pages[key] = r;
  }
  const redirects = rules?.redirects && typeof rules.redirects === 'object' ? rules.redirects : {};
  for (const [route, r] of Object.entries<any>(redirects).slice(0, MAX_ROUTES)) {
    const key = routeKey(route, domain);
    const destination = safeRelativePath(r?.destination);
    if (key && destination && destination !== key) clean.redirects[key] = { destination, status: 301, permanent: true };
  }
  return clean;
}

// ---------- storage ----------

function readDev(): Row[] {
  if (!fs.existsSync(DEV_FILE)) return [];
  try {
    return JSON.parse(fs.readFileSync(DEV_FILE, 'utf8'));
  } catch {
    return [];
  }
}

function writeDev(rows: Row[]) {
  fs.mkdirSync(path.dirname(DEV_FILE), { recursive: true });
  fs.writeFileSync(DEV_FILE, JSON.stringify(rows, null, 2), 'utf8');
}

function assertStorage() {
  if (!hasSupabaseAdmin() && process.env.NODE_ENV === 'production') {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY is not set');
  }
}

async function findRow(domain: string, ownerEmail: string): Promise<Row | null> {
  assertStorage();
  if (!hasSupabaseAdmin()) return readDev().find((r) => r.domain === domain && r.owner_email === ownerEmail) || null;
  const { data, error } = await getSupabaseAdmin().from(TABLE).select('*').eq('domain', domain).eq('owner_email', ownerEmail).limit(1);
  if (error) throw new Error(error.message);
  return (data?.[0] as Row) || null;
}

/** The rules a heal.js embed with this domain and site key should apply, or null. */
export async function rulesForEmbed(domain: string, siteKey: string): Promise<HealRules | null> {
  if (siteKey) {
    if (!hasSupabaseAdmin()) {
      if (process.env.NODE_ENV === 'production') return null;
      const row = readDev().find((r) => r.domain === domain && r.site_key === siteKey);
      return row ? sanitizeRules(row.rules, domain) : null;
    }
    const { data, error } = await getSupabaseAdmin().from(TABLE).select('rules').eq('domain', domain).eq('site_key', siteKey).limit(1);
    if (error) throw new Error(error.message);
    return data?.[0] ? sanitizeRules((data[0] as Row).rules, domain) : null;
  }
  // Embeds made before site keys existed: read-only rules shipped with the app in data/heal-rules/
  const legacy = path.join(LEGACY_DIR, `${domain.replace(/[^a-z0-9.-]/g, '_')}.json`);
  if (fs.existsSync(legacy)) {
    try {
      return sanitizeRules(JSON.parse(fs.readFileSync(legacy, 'utf8')), domain);
    } catch {}
  }
  return null;
}

/** This account's rules and site key for a domain, creating an empty entry on first use. */
export async function getOwnRules(domain: string, ownerEmail: string): Promise<{ rules: HealRules; siteKey: string }> {
  const row = await findRow(domain, ownerEmail);
  if (row) return { rules: sanitizeRules(row.rules, domain), siteKey: row.site_key };
  return saveOwnRules(domain, ownerEmail, emptyRules(domain));
}

export async function saveOwnRules(domain: string, ownerEmail: string, rules: HealRules): Promise<{ rules: HealRules; siteKey: string }> {
  const clean = sanitizeRules({ ...rules, updatedAt: undefined }, domain);
  clean.updatedAt = new Date().toISOString();
  const existing = await findRow(domain, ownerEmail);
  const siteKey = existing?.site_key || randomBytes(16).toString('hex');
  const row: Row = { domain, owner_email: ownerEmail, site_key: siteKey, rules: clean };

  if (!hasSupabaseAdmin()) {
    const rows = readDev().filter((r) => !(r.domain === domain && r.owner_email === ownerEmail));
    rows.push(row);
    writeDev(rows);
  } else {
    const { error } = await getSupabaseAdmin()
      .from(TABLE)
      .upsert({ ...row, updated_at: clean.updatedAt }, { onConflict: 'domain,owner_email' });
    if (error) throw new Error(error.message);
  }
  return { rules: clean, siteKey };
}

export const embedSnippet = (domain: string, siteKey: string) => {
  const base = (process.env.NEXT_PUBLIC_SITE_URL || 'https://rankmonk.in').replace(/\/$/, '');
  return `<script src="${base}/heal.js" data-site="${domain}" data-key="${siteKey}" async></script>`;
};
